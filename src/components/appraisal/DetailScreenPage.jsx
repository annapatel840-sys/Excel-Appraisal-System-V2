// import {
//   money as formatMoney,
//   plainNumberText,
//   moneyLakhs,
// } from "@/lib/currency-format";
// import {
//   EXCEPTION_NAME,
//   EXCEPTION_ROW_BG,
//   EXCEPTION_TEXT,
//   cycleCountText,
//   isExceptionRecord,
//   olderNormal,
// } from "@/lib/history-exceptions";
// import {
//   hikeAmountFromPct,
//   hikePctFromAmount,
//   roundPct,
// } from "@/lib/hike-math";
// import {
//   Fragment,
//   useCallback,
//   useDeferredValue,
//   useEffect,
//   useLayoutEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import { getSelectedEmpId, setSelectedEmpId } from "@/lib/selected-employee";
// import { useAppraisal } from "@/lib/appraisal-store";
// import { useAccess } from "@/lib/access-store";
// import {
//   NEW_TITLES,
//   INSTALLMENT_OPTIONS,
//   defaultInstallment,
//   inr,
//   totalOfPB,
//   totalBonus as calcTotalBonus,
//   newBaseSalary,
//   totalCTCWithRewards,
// } from "@/lib/appraisal-data";
// import { createPortal } from "react-dom";
// import { Bell, X } from "lucide-react";
// import { useBudget } from "@/lib/budget-store";
// import { useDistributionBudget } from "@/lib/distribution-budget";
// import { getExceptionalBonusSummary, ScheduleList } from "@/components/exceptional/ExceptionalBonusView";
// import {
//   BudgetStatsBar,
//   resolveBudgetAllocated,
//   sumBudgetConsumed,
//   sumTargetPB,
// } from "./BudgetStatsBar";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { useViewAs, currentUserMatchesManager } from "@/lib/view-as-store";
// import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
// import { useCurrentCycleName } from "@/lib/current-cycle";
// import { useNotices, withPreviewBudgetNotice } from "@/lib/notices";
// import { cycleKey, useEmployeeFeedback } from "@/lib/employee-feedback";
// import { useColumnResize } from "@/lib/use-column-resize";
// import { useSelectedLocation } from "@/lib/location-store";
// import { useIsTechEdLogin, useRemoteDetailNotes } from "@/lib/my-notes-api";
// import { DetailSidePanel, PANEL_MIN_W } from "./DetailSidePanel";
// import { cycleNameWithoutLocation } from "@/lib/cycle-name";

// const APPRAISAL_HISTORY_API_URL = catalystFunctionUrl("appraisalhistoryapi");
// const NAVY = "#12304f";
// const TEAL = "#14a3a3";
// /* Ledger look: Inter. Load it once in index.html:
//    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"> */
// const FONT = '"Inter", "Segoe UI", system-ui, Arial, sans-serif';
// /* Ledger tokens */
// const INK = "#102A43";
// const LTEAL = "#0B7A75";
// const LINE = "#E3E9EC";
// const SOFT = "#EEF3F3";
// const MUTED = "#5F7482";
// const GREEN = "#12805C";
// const RED = "#B42318";
// const CURRENT_CYCLE = "Apr-26";
// const DETAIL_EMPLOYEE_COLLATOR = new Intl.Collator(undefined, {
//   numeric: true,
//   sensitivity: "base",
// });

// /* ------------------------------------------------------------------
//    FRONTEND-ONLY SETTINGS (layout / banner). None of these touch data.
//    ------------------------------------------------------------------ */
// const BUDGET_PATH = "/budget-distribution";

// const NOTES_KEY = "appraisal.myNotes";
// const NOTE_DRAFT_KEY = "appraisal.noteDraft";

// const readStore = (key, fallback) => {
//   try {
//     const raw = window.localStorage.getItem(key);
//     return raw === null ? fallback : JSON.parse(raw);
//   } catch {
//     return fallback;
//   }
// };

// const writeStore = (key, value) => {
//   try {
//     window.localStorage.setItem(key, JSON.stringify(value));
//   } catch {
//     // storage unavailable — ignore
//   }
// };

// const formatNoteTime = () => {
//   const d = new Date();
//   return (
//     d.toLocaleDateString("en-GB", {
//       day: "2-digit",
//       month: "short",
//       year: "numeric",
//     }) +
//     " " +
//     `0${d.getHours()}`.slice(-2) +
//     ":" +
//     `0${d.getMinutes()}`.slice(-2)
//   );
// };

// function NotesPopover({ contextLabel, floating = false, onClose }) {
//   // A Tech-Ed login keeps these notes in the account (LastEdit_MyNotes table),
//   // per location. Every other login keeps them in this browser, as before.
//   const techEd = useIsTechEdLogin();
//   const [location] = useSelectedLocation();
//   const remote = useRemoteDetailNotes(techEd, location);
//   const [localNotes, setNotes] = useState(() => readStore(NOTES_KEY, []));
//   const notes = remote ? remote.notes : localNotes;
//   const [saveProblem, setSaveProblem] = useState("");
//   const [text, setText] = useState(() => readStore(NOTE_DRAFT_KEY, ""));
//   const [tie, setTie] = useState(true);
//   const [saving, setSaving] = useState(false);
//   const [justSaved, setJustSaved] = useState(false);
//   const canSave = text.trim().length > 0 && !saving;

//   useEffect(() => {
//     if (!justSaved) return undefined;
//     const timer = setTimeout(() => setJustSaved(false), 1800);
//     return () => clearTimeout(timer);
//   }, [justSaved]);

//   const onTextChange = (value) => {
//     setText(value);
//     setJustSaved(false);
//     writeStore(NOTE_DRAFT_KEY, value);
//   };

//   const saveNote = async () => {
//     const trimmed = text.trim();
//     if (!trimmed || saving) return;

//     if (remote) {
//       setSaveProblem("");
//       setSaving(true);
//       try {
//         await remote.add({ text: trimmed, ctx: tie ? contextLabel : "" });
//         setText("");
//         writeStore(NOTE_DRAFT_KEY, "");
//         setJustSaved(true);
//       } catch (error) {
//         // The draft stays in the box so nothing is lost.
//         setSaveProblem(error?.message || "The note could not be saved.");
//       } finally {
//         setSaving(false);
//       }
//       return;
//     }

//     const next = [
//       ...notes,
//       {
//         id: String(Date.now()),
//         at: formatNoteTime(),
//         text: trimmed,
//         ctx: tie ? contextLabel : "",
//       },
//     ];

//     setNotes(next);
//     writeStore(NOTES_KEY, next);
//     setText("");
//     writeStore(NOTE_DRAFT_KEY, "");
//     setJustSaved(true);
//   };

//   const clearDraft = () => {
//     setText("");
//     writeStore(NOTE_DRAFT_KEY, "");
//   };

//   const deleteNote = async (id) => {
//     if (remote) {
//       setSaveProblem("");
//       try {
//         await remote.remove(id);
//       } catch (error) {
//         setSaveProblem(error?.message || "The note could not be deleted.");
//       }
//       return;
//     }
//     const next = notes.filter((note) => note.id !== id);
//     setNotes(next);
//     writeStore(NOTES_KEY, next);
//   };

//   return (
//     <div
//       className={`${floating ? "" : "absolute right-0 top-full mt-1.5"} z-[300] w-[380px] max-w-[calc(100vw-1rem)] rounded-xl border bg-white px-3.5 py-3 text-[12.5px] text-[#111827] shadow-[0_8px_24px_rgba(17,24,39,.14)]`}
//       style={{ fontFamily: FONT }}
//     >
//       <h4
//         className="mb-1.5 flex items-center justify-between text-[13px] font-extrabold"
//         style={{ color: NAVY }}
//       >
//         My notes
//         <span className="ml-auto flex items-center gap-2">
//           {remote && (
//             <span className="text-[11px] font-semibold" style={{ color: MUTED }}>
//               {remote.status === "loading"
//                 ? "Loading your notes…"
//                 : remote.status === "failed"
//                   ? "Could not reach your account"
//                   : "Saved to your account · only you see them"}
//             </span>
//           )}
//           {onClose && (
//             <button
//               type="button"
//               onClick={onClose}
//               aria-label="Close My notes"
//               title="Close"
//               className="inline-flex size-6 items-center justify-center rounded-md text-[#64748b] transition-colors hover:bg-[#eef2f7] hover:text-[#102a43] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2f6fed]"
//             >
//               <X className="size-4" strokeWidth={2.25} />
//             </button>
//           )}
//         </span>
//       </h4>

//       <textarea
//         value={text}
//         onChange={(event) => onTextChange(event.target.value)}
//         onKeyDown={(event) => {
//           if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
//             event.preventDefault();
//             saveNote();
//           }
//         }}
//         placeholder="Write a note…"
//         className="min-h-[90px] w-full resize-y rounded-md border p-2 text-[12.5px] outline-none focus:border-[#102a43]"
//         style={{ borderColor: "#d1d5db" }}
//       />

//       <label
//         className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold"
//         style={{ color: "#374151" }}
//       >
//         <input
//           type="checkbox"
//           checked={tie}
//           onChange={(event) => setTie(event.target.checked)}
//           className="accent-[#102a43]"
//         />
//         Mention the employee on screen
//       </label>

//       <div className="mt-2 flex items-center justify-end gap-2">
//         <span
//           aria-live="polite"
//           className="mr-auto text-[11px] font-semibold"
//           style={{ color: justSaved ? "#166534" : MUTED }}
//         >
//           {saving
//             ? "Saving…"
//             : justSaved
//               ? "✓ Note saved"
//               : text.trim()
//                 ? "Draft kept · Ctrl+Enter to save"
//                 : ""}
//         </span>

//         <button
//           type="button"
//           onClick={clearDraft}
//           disabled={!text.trim() || saving}
//           className="h-8 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 text-[12px] font-bold text-[#374151] transition-colors hover:border-[#102a43] hover:text-[#102a43] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#d1d5db] disabled:hover:text-[#374151]"
//         >
//           Clear
//         </button>

//         <button
//           type="button"
//           onClick={saveNote}
//           disabled={!canSave}
//           className="h-8 whitespace-nowrap rounded-md border border-[#102a43] bg-[#102a43] px-4 text-[12px] font-bold text-white transition-colors hover:bg-[#1b3f63] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f6fed] active:bg-[#0b1f33] disabled:cursor-not-allowed disabled:border-[#d1d5db] disabled:bg-[#e5e7eb] disabled:text-[#9ca3af]"
//         >
//           {saving ? "Saving…" : "Save note"}
//         </button>
//       </div>

//       <div className="mt-2 max-h-[260px] overflow-auto">
//         {saveProblem ? (
//           <div
//             className="py-1 text-[12px] font-semibold"
//             style={{ color: RED }}
//           >
//             {saveProblem}
//           </div>
//         ) : null}
//         {notes.length === 0 ? (
//           <div className="py-2 text-[12px]" style={{ color: MUTED }}>
//             {remote && remote.status === "loading"
//               ? "Loading…"
//               : "No saved notes yet."}
//           </div>
//         ) : (
//           notes.map((note) => (
//             <div
//               key={note.id}
//               className="mb-1.5 rounded-md border p-2"
//               style={{ borderColor: LINE }}
//             >
//               <div className="text-[10.5px]" style={{ color: MUTED }}>
//                 {note.at}
//                 {note.ctx ? ` · ${note.ctx}` : ""}
//               </div>
//               <div className="mt-0.5 whitespace-pre-wrap text-[12px]">
//                 {note.text}
//               </div>
//               <button
//                 type="button"
//                 onClick={() => deleteNote(note.id)}
//                 className="mt-1 text-[10.5px] font-semibold"
//                 style={{ color: RED }}
//               >
//                 Delete
//               </button>
//             </div>
//           ))
//         )}
//       </div>
//     </div>
//   );
// }

// // Fields the screen can edit; used only to paint the "Edited this cycle" green.
// const EDIT_FIELDS = [
//   "hikeAmount",
//   "newRB",
//   "allocatedPBAmount",
//   "pbInstallment",
//   "targetPBNextYear",
//   "targetPBCriteria",
//   "newTitle",
//   "compManagerRemarks",
// ];

// /* ------------------------------------------------------------------
//    LAYOUT
//    Screen 1 (exactly one viewport): banner + Compensation + Metrics +
//    Feedback + Previous / Save & next. It never scrolls.
//    The compensation table is measured and scaled to fit the space it
//    gets (useFitScale), so nothing overlaps at any resolution.
//    Screen 2: Employee History - reached by scrolling the page only.
//    If your app header is not 72px tall, change --ds-offset.
//    ------------------------------------------------------------------ */
// const DS_CSS = `
// .ds-root{--ds-offset:66px;margin-top:-6px;height:calc(100dvh - var(--ds-offset));overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#C4CED6 transparent}
// .ds-screen{display:grid;grid-template-rows:auto minmax(0,1fr);row-gap:6px;height:calc(100dvh - var(--ds-offset));min-height:0;overflow:hidden}
// .ds-main{display:grid;grid-template-columns:var(--ds-cols);grid-template-rows:minmax(0,1fr);gap:8px;padding:0 12px 4px;min-width:0;min-height:0;overflow:hidden}
// .ds-main>*{min-width:0;min-height:0}
// .ds-card{display:flex;flex-direction:column;background:#fff;border:1px solid #E3E9EC;border-radius:10px;box-shadow:0 1px 2px rgba(16,42,67,.04);overflow:hidden;min-width:0;min-height:0}
// .ds-left{height:100%}
// .ds-panel-scroll{position:relative;flex:1 1 0;min-width:0;min-height:0;overflow:hidden}
// .ds-fit{position:absolute;top:0;left:0;transform-origin:top left}
// .ds-foot{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:4px 12px;border-top:1px solid #E3E9EC;background:#fff}
// .ds-side,.ds-side *{font-family:"Inter","Segoe UI",system-ui,Arial,sans-serif}
// .ds-side{position:relative;min-width:0;min-height:0;overflow:hidden}
// .ds-side>.ds-card{width:100%;height:100%}
// .ds-side .rp{zoom:.96}
// .ds-scroll{min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:#C4CED6 transparent}
// .ds-hist{margin:0 12px 14px;min-height:240px}
// .ds-vbtn{writing-mode:vertical-rl;transform:rotate(180deg)}
// .ds-rail{display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:10px;min-width:0;min-height:0}
// .ds-tab{writing-mode:vertical-rl;background:${NAVY};color:#fff;border:0;border-radius:8px;padding:14px 7px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
// .ds-tab:hover{background:#0c2740}
// .ds-marquee{display:inline-block;min-width:max-content;white-space:nowrap;animation:dsBudgetMarquee 28s linear infinite}
// .ds-mq-item{display:inline-block}
// .ds-mq-item+.ds-mq-item{margin-left:30px}
// .ds-mq-dot{font-weight:900;font-size:15px;line-height:1;color:#b42318;margin-right:8px;vertical-align:middle}
// .ds-marquee:hover{animation-play-state:paused}
// @keyframes dsBudgetMarquee{from{transform:translateX(0)}to{transform:translateX(-100%)}}
// .ds-root button{cursor:pointer}
// .ds-root button:disabled{cursor:not-allowed}
// @media (max-width:999px){
// .ds-screen{display:block;height:auto;overflow:visible}
// .ds-main{display:flex;flex-direction:column;overflow:visible}
// .ds-left{height:calc(100dvh - var(--ds-offset) - 60px);flex:none}
// .ds-side{flex:none;min-height:340px}
// .ds-rail{flex-direction:row;justify-content:flex-end;flex:none}
// .ds-tab{writing-mode:horizontal-tb;padding:7px 14px}
// }
// `;

// const textOrDash = (value) =>
//   value !== null && value !== undefined && String(value).trim() !== ""
//     ? String(value)
//     : "—";

// const getCycleName = (value) => {
//   if (value === null || value === undefined || value === "") return "";
//   if (typeof value === "string" || typeof value === "number") {
//     const text = String(value).trim();
//     return /^\d+$/.test(text) ? "" : text;
//   }
//   if (typeof value === "object") {
//     for (const key of [
//       "appraisal_cycle_name",
//       "cycle_name",
//       "cycleName",
//       "name",
//       "display_value",
//       "value",
//       "label",
//     ]) {
//       const name = getCycleName(value[key]);
//       if (name) return name;
//     }
//   }
//   return "";
// };

// // Same record mapping as the Appraisal Sheet's history panel.
// const normalizeHistoryRecord = (record) => {
//   // Payroll_Data uses fy_year/current_annual_base_pay/total_CTC_with_rewards;
//   // older history rows may instead use appraisal_year/base_pay/new_ctc.
//   const basePay =
//     Number(record?.base_pay ?? record?.current_annual_base_pay) || 0;
//   const hike = Number(record?.hike_amount) || 0;
//   const year = record?.appraisal_year ?? record?.fy_year;
//   const cycleName =
//     getCycleName(record?.appraisal_cycle_name) ||
//     getCycleName(record?.appraisalCycleName) ||
//     getCycleName(record?.cycle_name);
//   return {
//     cycleName: cycleName || textOrDash(year),
//     cycleType: String(
//       record?.appraisal_cycle_type ?? record?.cycle_type ?? "",
//     ).trim(),
//     year: textOrDash(year),
//     basePay,
//     joiningBonus: Number(record?.joining_bonus) || 0,
//     performanceBonus: Number(record?.performance_bonus) || 0,
//     retentionBonus:
//       record?.retention_bonus !== null &&
//       record?.retention_bonus !== undefined &&
//       String(record.retention_bonus).trim() !== ""
//         ? Number(record.retention_bonus) || 0
//         : record?.total_bonus !== null &&
//             record?.total_bonus !== undefined &&
//             String(record.total_bonus).trim() !== ""
//           ? Math.max(
//               0,
//               (Number(record.total_bonus) || 0) -
//                 (Number(record.performance_bonus) || 0) -
//                 (Number(record.joining_bonus) || 0),
//             )
//           : Math.max(
//               0,
//               (Number(record?.new_ctc ?? record?.total_CTC_with_rewards) || 0) -
//                 (Number(record?.new_base_pay) || basePay + hike) -
//                 (Number(record?.performance_bonus) || 0) -
//                 (Number(record?.joining_bonus) || 0),
//             ),
//     totalBonus: Number(record?.total_bonus) || 0,
//     hikeAmount: hike,
//     title: textOrDash(record?.title ?? record?.new_title ?? record?.newTitle),
//     designation:
//       record?.designation
//         ? String(record.designation)
//         : textOrDash(record?.title ?? record?.new_title ?? record?.newTitle),
//     rating: record?.rating ? String(record.rating) : "—",
//     feedback: record?.manager_rating ? String(record.manager_rating) : "—",
//     targetPB:
//       Number(
//         record?.target_performance_bonus ?? record?.target_performance_agreed,
//       ) || 0,
//     // A cycle's Total CTC is its own parts added up (new base pay + joining + performance + retention
//     // bonus), so the History grid always agrees with the columns beside it. A stored total is shown only
//     // when the row has no bonus columns to add up.
//     newCTC: (() => {
//       const hasParts =
//         basePay > 0 &&
//         String(record?.performance_bonus ?? "").trim() !== "" &&
//         String(record?.retention_bonus ?? "").trim() !== "";
//       if (hasParts) {
//         return (
//           (Number(record?.new_base_pay) || basePay + hike) +
//           (Number(record?.joining_bonus) || 0) +
//           (Number(record?.performance_bonus) || 0) +
//           (Number(record?.retention_bonus) || 0)
//         );
//       }
//       return Number(record?.new_ctc ?? record?.total_CTC_with_rewards) || 0;
//     })(),
//     newBasePay: Number(record?.new_base_pay) || basePay + hike,
//     criteria: record?.target_pb_criteria
//       ? String(record.target_pb_criteria)
//       : "",
//     remarks: record?.comp_manager_remarks
//       ? String(record.comp_manager_remarks)
//       : record?.remarks
//         ? String(record.remarks)
//         : "",
//   };
// };

// // Newest cycle first — same ordering as the Appraisal Sheet's history.
// const historyYearOrder = (value) => {
//   const year = String(value || "").trim();
//   const fiscal = year.match(/(?:FY\s*)?(\d{4})\s*[-/–]\s*(\d{2,4})/i);
//   if (fiscal) {
//     const end =
//       fiscal[2].length === 2 ? Number(`20${fiscal[2]}`) : Number(fiscal[2]);
//     return end * 100 + 1;
//   }
//   const fullYear = year.match(/(?:19|20)\d{2}/);
//   if (fullYear) return Number(fullYear[0]) * 100;
//   const shortYear = year.match(
//     /(?:Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Jan|Feb|Mar)[-\s](\d{2})/i,
//   );
//   if (shortYear) return Number(`20${shortYear[1]}`) * 100;
//   return 0;
// };

// // Sort position of a history row. An Exceptional cycle often has no usable
// // year value (shown as a dash), which used to rank it 0 and push it to the
// // bottom of the panel. Every cycle name carries its year ("India - Exceptional
// // 2028"), so rank all rows by the name's year and use the year column only as
// // a fallback; that keeps Exceptional rows on the same scale as Annual rows.
// const historyRecordOrder = (record) =>
//   historyYearOrder(record?.cycleName) || historyYearOrder(record?.year);

// const sortHistoryDesc = (a, b) =>
//   historyRecordOrder(b) - historyRecordOrder(a) ||
//   // Same year: an exception happens after that year's annual cycle (newer).
//   Number(isExceptionRecord(b)) - Number(isExceptionRecord(a)) ||
//   String(b.year).localeCompare(String(a.year));

// /*
//  * Shared page-lifetime history cache. The App starts this request as soon as
//  * the user opens Detailed Screen (before the roster finishes loading), and
//  * the screen consumes the same promise instead of starting a second request.
//  */
// const detailHistoryPromises = new Map();

// // The employee on screen skips the request queue (it is one small read the user
// // is waiting on); neighbours preloaded in the background pass background: true
// // and queue normally.
// export function prefetchDetailHistory(
//   empId,
//   { background = false, cycleName = "", fast = false } = {},
// ) {
//   const employeeKey = String(empId || "").trim();
//   if (!employeeKey) return Promise.resolve([]);
//   const key = `${employeeKey}::${normalizeYearKey(cycleName)}`;
//   const existing = detailHistoryPromises.get(key);
//   if (existing) return existing;

//   const promise = (async () => {
//     const params = new URLSearchParams({ emp_id: employeeKey });
//     if (cycleName) params.set("cycle_name", cycleName);
//     const response = await catalystFetch(
//       `${APPRAISAL_HISTORY_API_URL}?${params.toString()}`,
//       background && !fast ? {} : { priority: "high" },
//     );
//     if (!response.ok) {
//       throw new Error(`History request failed (${response.status}).`);
//     }
//     const result = await response.json();
//     if (!result?.success) {
//       throw new Error(result?.message || "Failed to load history.");
//     }
//     const records = Array.isArray(result?.data) ? result.data : [];
//     return records.map(normalizeHistoryRecord).sort(sortHistoryDesc);
//   })();

//   detailHistoryPromises.set(key, promise);
//   promise.catch(() => {
//     if (detailHistoryPromises.get(key) === promise)
//       detailHistoryPromises.delete(key);
//   });
//   return promise;
// }

// const yearNumberFromCycle = (cycleName) => {
//   const match = String(cycleName || "").match(/(\d{2,4})$/);
//   if (!match) return null;
//   return match[1].length === 2 ? `20${match[1]}` : match[1];
// };

// // Same "is this the current cycle" rule as the Appraisal Sheet.
// const isCurrentYearRecord = (record, currentCycleName = CURRENT_CYCLE) => {
//   const cycleKey = normalizeYearKey(record?.cycleName);
//   const currentCycleKey = normalizeYearKey(currentCycleName);
//   if (cycleKey && currentCycleKey && cycleKey === currentCycleKey) return true;
//   if (record?.cycleName && cycleKey && currentCycleKey) return false;
//   const year = String(record?.year ?? "").trim();
//   const currentYear = yearNumberFromCycle(currentCycleName);
//   if (year === currentYear) return true;
//   const fiscal = year.match(/(\d{4})\s*[-/–]\s*(\d{2,4})/);
//   if (fiscal) {
//     const endYear = fiscal[2].length === 2 ? `20${fiscal[2]}` : fiscal[2];
//     return endYear === currentYear;
//   }
//   return normalizeYearKey(year) === currentCycleKey;
// };

// const HISTORY_COLUMNS = [
//   { key: "basePay", label: "Current Base Pay", formula: "(A)" },
//   { key: "joiningBonus", label: "Joining Bonus", formula: "(B)" },
//   { key: "performanceBonus", label: "Performance Bonus", formula: "(C)" },
//   { key: "retentionBonus", label: "Retention Bonus", formula: "(D)" },
//   {
//     key: "hikeAmount",
//     label: "Hike Amount",
//     note: "(On Current Base Pay)",
//     formula: "(E)",
//   },
//   { key: "totalBonus", label: "Total Bonus", formula: "(B+C+D)" },
//   { key: "newCTC", label: "Total CTC with Rewards", formula: "(A+B+C+D+E)" },
//   { key: "targetPB", label: "Target PB", formula: "" },
//   { key: "newBasePay", label: "New Base Pay", formula: "(A+E)" },
// ];
// // History column -> Appraisal Sheet field whose Access limit applies to it
// // (same map as the Appraisal Sheet history panel). Joining Bonus has no field.
// const HISTORY_COLUMN_FIELD = {
//   basePay: "currentAnnualBasePay",
//   performanceBonus: "allocatedPBAmount",
//   retentionBonus: "newRB",
//   totalBonus: "totalBonus",
//   hikeAmount: "hikeAmount",
//   newCTC: "totalCTCWithRewards",
//   targetPB: "targetPBNextYear",
//   newBasePay: "newBaseSalary",
// };
// // Names used in the "cannot change" message.
// const EDIT_FIELD_LABEL = {
//   hikeAmount: "Hike Amount",
//   hikePct: "Hike %",
//   allocatedPBAmount: "Performance Bonus",
//   pbInstallment: "PB Instalment",
//   newRB: "Retention Bonus",
//   targetPBNextYear: "Target PB for Next Year",
//   targetPBCriteria: "Target PB Criteria",
//   newTitle: "New Title",
//   eligibleForPromotion: "Eligible for Promotion",
//   compManagerRemarks: "Comp Manager Remarks",
// };
// // Fields the side panel / header read; a hidden one is blanked before it is passed on.
// const PANEL_FIELDS = [
//   "name",
//   "designation",
//   "reportingManager",
//   "compManager",
//   "wissenExperience",
//   "totalExperience",
//   "managerRating",
//   "interviewCount",
//   "rrPercent",
//   "grossMargin",
//   "currentAnnualBasePay",
//   "targetPBAllocatedForMay",
//   "pbToBePaid",
//   "rbToBePaid",
//   "allocatedPBAmount",
//   "newRB",
//   "hikeAmount",
//   "hikePct",
//   "targetPBNextYear",
//   "targetPBCriteria",
//   "compManagerRemarks",
//   "eligibleForPromotion",
//   "newTitle",
//   "atRisk",
// ];
// // Same grey as ReadOnlyInput: a field you may view but not change.
// const lockedStyle = {
//   borderColor: "#AEBBC9",
//   background: "#D3DBE4",
//   color: "#1F2937",
//   WebkitTextFillColor: "#1F2937",
//   cursor: "not-allowed",
// };
// const LOCKED_TITLE = "You can view this field but not change it.";

// // priorVals()/the live row keep their original order (base, joining, PB, RB,
// // total bonus, hike, CTC, target PB, new base); this maps each displayed
// // column to its slot there, so Hike Amount shows before Total Bonus.
// const HIST_VAL_ORDER = [0, 1, 2, 3, 5, 4, 6, 7, 8];

// // Designation for a cycle comes from Feedback & Rating; falls back to the
// // history record's own designation so nothing goes blank.
// const feedbackDesignation = (items, ...cycleNames) => {
//   for (const name of cycleNames) {
//     const key = cycleKey(name);
//     if (!key) continue;
//     const hit = (items || []).find(
//       (entry) => cycleKey(entry.cycleName) === key && entry.desig,
//     );
//     if (hit) return hit.desig;
//   }
//   return "";
// };

// const fmt = (n) => formatMoney(Math.round(Number(n) || 0));
// const lakhs = (n) => moneyLakhs(Number(n) || 0);
// const dash = (v) => (v === null || v === undefined || v === "" ? "—" : v);
// const yrs = (v) => {
//   const d = dash(v);
//   return d === "—" || /yr/i.test(String(d)) ? d : `${d} yrs`;
// };
// const pctText = (v) => {
//   const d = dash(v);
//   return d === "—" || /%/.test(String(d)) ? d : `${d}%`;
// };
// const ordinal = (n) => {
//   const s = ["th", "st", "nd", "rd"];
//   const v = n % 100;
//   return n + (s[(v - 20) % 10] || s[v] || s[0]);
// };
// const signedPct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
// const signedNum = (v) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${fmt(Math.abs(v))}`;
// const isBlank = (v) => v === "" || v === null || v === undefined;
// // Blank stays blank (like the grid's numeric cells); otherwise format.
// const fmtOrBlank = (n) => (isBlank(n) ? "" : fmt(n));
// // Parse a formatted amount; an empty input stays "" instead of 0.
// const parseAmount = (raw) => {
//   const cleaned = plainNumberText(raw ?? "").replace(/[^0-9.]/g, "");
//   return cleaned === "" ? "" : Number(cleaned) || 0;
// };
// const blankStr = (v) => (isBlank(v) ? "" : String(v));
// const normalizeYearKey = (y) =>
//   cycleNameWithoutLocation(y)
//     .trim()
//     .toLowerCase()
//     .replace(/[^a-z0-9]/g, "");
// // Same formulas the history grid already used for prior cycles.
// const priorVals = (h) => {
//   const tb = (h.performanceBonus || 0) + (h.retentionBonus || 0);
//   return [
//     h.basePay,
//     h.joiningBonus,
//     h.performanceBonus,
//     h.retentionBonus,
//     tb,
//     h.hikeAmount,
//     (h.newBasePay || 0) + tb,
//     h.targetPB,
//     h.newBasePay,
//   ];
// };

// // Shared look for editable controls: lightest green with dark, bold-ish text
// // so values stay clearly readable; a stronger green once changed this cycle.
// const EDITABLE_BG = "#DCF1E3";
// const EDITABLE_BORDER = "#86C8A3";
// const EDITED_BG = "#BFE5CE";
// const EDITED_BORDER = "#3F9A7C";
// const editableStyle = {
//   borderColor: EDITABLE_BORDER,
//   background: EDITABLE_BG,
//   color: "#0E2A3B",
//   fontWeight: 600,
// };
// const editedStyle = {
//   borderColor: EDITED_BORDER,
//   background: EDITED_BG,
//   color: "#073B33",
//   fontWeight: 700,
// };
// const fieldStyle = (edited) => (edited ? editedStyle : editableStyle);

// const COMP_COLS =
//   "minmax(120px,0.95fr) minmax(130px,0.95fr) minmax(170px,1.25fr) minmax(110px,0.75fr)";

// // typed text -> number for the live (while typing) calculations; empty = 0.
// const draftNum = (s) => {
//   const v = parseAmount(s);
//   return v === "" ? 0 : v;
// };
// // tolerant parse ("3,50,000", "₹350000.00", 350000 all work).
// const toNum = (v) => {
//   const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
//   return Number.isFinite(n) ? n : 0;
// };

// /* ------------------------------------------------------------------
//    useFitScale: measures the natural height of the table and scales it
//    so it always fits the box it is given (height AND width). Capped at
//    100%, floored at MIN. Re-measures on resize / employee / content change.
//    ------------------------------------------------------------------ */
// const FIT_BASE_WIDTH = 700;
// const FIT_MAX = 1.3; // table may grow past 100% to use spare height
// const FIT_MIN = 0.55; // below this the table scrolls instead of shrinking
// function useFitScale(ready = true) {
//   const boxRef = useRef(null);
//   const fitRef = useRef(null);
//   const [scale, setScale] = useState(1);
//   const [scrolls, setScrolls] = useState(false);
//   // Browser zoom at the time the screen opened. Zooming in later makes the window fewer CSS pixels
//   // tall; without this the fit-to-height shrink would cancel the zoom (Ctrl + looked dead).
//   const baseDprRef = useRef(null);

//   useLayoutEffect(() => {
//     // The table is only rendered once an employee is available. Re-run when
//     // it appears; otherwise the refs are still empty on first mount, nothing
//     // is observed, and the table stays at 100% (looks zoomed) forever.
//     const box = boxRef.current;
//     const fit = fitRef.current;
//     if (!ready || !enabled || !box || !fit) return undefined;
//     const calc = () => {
//       const needH = fit.offsetHeight || 1; // layout height ignores transforms
//       const availH = box.clientHeight;
//       const availW = box.clientWidth;
//       if (!availH || !availW) return;
//       const dpr = window.devicePixelRatio || 1;
//       if (baseDprRef.current === null) baseDprRef.current = dpr;
//       const zoomIn = Math.max(1, dpr / baseDprRef.current);
//       const s = Math.max(
//         FIT_MIN,
//         Math.min(FIT_MAX, (availH / needH) * zoomIn, availW / FIT_BASE_WIDTH),
//       );
//       setScale((prev) => (Math.abs(prev - s) > 0.004 ? s : prev));
//       // Zoomed in: the table is taller than the panel, so the panel scrolls.
//       const tooTall = needH * s > availH + 1;
//       setScrolls((prev) => (prev === tooTall ? prev : tooTall));
//     };

//     // Measure synchronously only on first mount. On employee changes, let the
//     // observer measure after layout so this read cannot block the navigation
//     // paint with a forced reflow.
//     calc();
//     const ro = new ResizeObserver(calc);
//     ro.observe(box);
//     ro.observe(fit);
//     window.addEventListener("resize", calc);
//     return () => {
//       ro.disconnect();
//       window.removeEventListener("resize", calc);
//     };
//   }, [ready]);

//   return { boxRef, fitRef, scale, scrolls };
// }

// /* ------------------------------------------------------------------
//    SMALL PRESENTATIONAL COMPONENTS
//    ------------------------------------------------------------------ */
// const BANNER_BTN =
//   "min-w-[92px] shrink-0 rounded border border-[#c4ced6] bg-[#eef3f3] px-3 py-1 text-center text-[11px] font-semibold text-[#102a43] hover:bg-[#e4ecec]";

// /* Live notices (budget change, bulk edit, data upload, employee status
//    change) — the same ones the Appraisal Sheet bell shows. Layout:
//    [tag] [marquee] [View budget — only for a budget notice] [Got it].
//    "Got it" hides what has been read; a new change brings a new notice. */
// function BudgetBanner({ notices, onGotIt, onViewBudget }) {
//   // The bar is always shown; with nothing new it says so (no scrolling).
//   if (!notices || notices.length === 0) {
//     return (
//       <div className="flex h-full items-center gap-3 rounded-md border border-[#e3e9ec] bg-white px-3 py-1.5">
//         <span className="inline-flex shrink-0 items-center gap-2 text-[12px] font-bold text-[#102a43]">
//           <span className="text-[#0b7a75]">●</span>
//           Notices
//         </span>
//         <span className="min-w-0 flex-1 truncate text-[12px] text-[#5f7482]">
//           No new notices for this cycle. Budget changes, bulk edits, uploads and
//           status changes will appear here.
//         </span>
//       </div>
//     );
//   }

//   const first = notices[0];
//   const label =
//     notices.length > 1 ? `${first.tag} +${notices.length - 1}` : first.tag;
//   const noticeText = notices
//     .map((n) => (n.sub ? `${n.text} (${n.sub})` : n.text))
//     .join("   •   ");
//   const hasBudget = notices.some((n) => n.kind === "budget");

//   // Same size and look as the notice on the Appraisal Sheet.
//   return (
//     <div className="flex h-full items-center gap-3 rounded-md border border-[#e3e9ec] bg-white px-3 py-1.5">
//       <span className="inline-flex shrink-0 items-center gap-2 text-[12px] font-bold text-[#102a43]">
//         <span className="text-[#b42318]">▲</span>
//         {label}
//       </span>
//       <span
//         className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[12px] text-[#3e4c59]"
//         aria-label={noticeText}
//       >
//         {/* Speed follows the text length (about 30px a second), so a long list is no faster than a short one. */}
//         <span
//           className="ds-marquee"
//           style={{
//             animationDuration: `${Math.max(28, Math.ceil(noticeText.length * 0.2))}s`,
//           }}
//         >
//           {notices.map((n, i) => (
//             <span key={i} className="ds-mq-item">
//               <b className="ds-mq-dot" aria-hidden="true">
//                 ●
//               </b>
//               {n.sub ? `${n.text} (${n.sub})` : n.text}
//             </span>
//           ))}
//         </span>
//       </span>
//       {hasBudget && (
//         <button type="button" onClick={onViewBudget} className={BANNER_BTN}>
//           View budget
//         </button>
//       )}
//     </div>
//   );
// }

// /* My notes button for the blue employee bar. The popover is drawn through a
//    portal (fixed position) because the card around the bar clips overflow. */
// function NotesButton({ employee }) {
//   const [notesOpen, setNotesOpen] = useState(false);
//   const [anchor, setAnchor] = useState({ top: 0, right: 0 });
//   const btnRef = useRef(null);

//   const techEd = useIsTechEdLogin();
//   const [location] = useSelectedLocation();
//   const remote = useRemoteDetailNotes(techEd, location);
//   const reloadRemote = remote ? remote.reload : null;

//   // The pop-up keeps its own copy; read the account again once it closes so
//   // the count on the button matches.
//   const wasOpenRef = useRef(false);
//   useEffect(() => {
//     if (wasOpenRef.current && !notesOpen && reloadRemote) reloadRemote();
//     wasOpenRef.current = notesOpen;
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [notesOpen]);

//   const notesCount = useMemo(() => {
//     if (remote) return remote.notes.length;
//     const saved = readStore(NOTES_KEY, []);
//     return Array.isArray(saved) ? saved.length : 0;
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [notesOpen, remote ? remote.notes : null]);

//   useEffect(() => {
//     if (!notesOpen) return undefined;
//     const handleOutside = (event) => {
//       if (!event.target?.closest?.("[data-detail-notes]")) setNotesOpen(false);
//     };
//     document.addEventListener("mousedown", handleOutside);
//     return () => document.removeEventListener("mousedown", handleOutside);
//   }, [notesOpen]);

//   const toggle = () => {
//     if (!notesOpen && btnRef.current) {
//       const r = btnRef.current.getBoundingClientRect();
//       setAnchor({
//         top: r.bottom + 6,
//         right: Math.max(8, window.innerWidth - r.right),
//       });
//     }
//     setNotesOpen((previous) => !previous);
//   };

//   return (
//     <div className="shrink-0" data-detail-notes>
//       <button
//         ref={btnRef}
//         type="button"
//         onClick={toggle}
//         aria-expanded={notesOpen}
//         className="inline-flex h-6 items-center whitespace-nowrap rounded-md border border-white/40 bg-white/10 px-2.5 text-[11.5px] font-bold text-white hover:bg-white/20"
//         style={{ fontFamily: FONT }}
//       >
//         ✎ My notes
//         {notesCount > 0 && (
//           <span className="ml-1.5 rounded-[9px] bg-white px-1.5 text-[10.5px] font-extrabold text-[#102a43]">
//             {notesCount}
//           </span>
//         )}
//       </button>
//       {notesOpen &&
//         createPortal(
//           <div
//             data-detail-notes
//             style={{
//               position: "fixed",
//               top: anchor.top,
//               right: anchor.right,
//               zIndex: 400,
//             }}
//           >
//             <NotesPopover
//               floating
//               onClose={() => setNotesOpen(false)}
//               contextLabel={
//                 employee
//                   ? `${employee.name} (${employee.empId}) · ${CURRENT_CYCLE}`
//                   : `Detailed Screen · ${CURRENT_CYCLE}`
//               }
//             />
//           </div>,
//           document.body,
//         )}
//     </div>
//   );
// }

// function CompHead({ children }) {
//   return (
//     <div
//       style={{
//         background: SOFT,
//         color: INK,
//         fontWeight: 700,
//         fontSize: "14.5px",
//         padding: "4px 10px",
//         borderBottom: `1px solid ${LINE}`,
//         borderRight: `1px solid ${LINE}`,
//       }}
//     >
//       {children}
//     </div>
//   );
// }

// function Cell({ children, strong, align }) {
//   return (
//     <div
//       style={{
//         display: "flex",
//         flexDirection: "column",
//         justifyContent: "center",
//         alignItems: align === "right" ? "flex-end" : "stretch",
//         gap: 2,
//         padding: strong ? "4px 10px" : "3px 8px",
//         fontSize: "14px",
//         borderBottom: `1px solid ${LINE}`,
//         borderRight: `1px solid ${LINE}`,
//         minWidth: 0,
//         fontWeight: strong ? 700 : 400,
//         color: INK,
//       }}
//     >
//       {children}
//     </div>
//   );
// }

// function ReadOnlyInput({ value, bold, tall = false }) {
//   return (
//     <input
//       type="text"
//       readOnly
//       disabled
//       value={value}
//       className="h-[30px] w-full min-w-0 rounded border px-2.5 text-[12.5px]"
//       style={{
//         borderColor: "#AEBBC9",
//         background: "#D3DBE4",
//         color: "#1F2937",
//         WebkitTextFillColor: "#1F2937",
//         fontWeight: bold ? 800 : 400,
//       }}
//     />
//   );
// }

// function EditInput({
//   value,
//   defaultValue,
//   onLive,
//   onCommit,
//   edited,
//   invalid = false,
//   className = "",
//   locked = false,
// }) {
//   const controlled = value !== undefined;
//   const valueProps = controlled ? { value } : { defaultValue };
//   return (
//     <input
//       type="text"
//       inputMode="decimal"
//       {...valueProps}
//       disabled={locked}
//       readOnly={locked}
//       title={locked ? LOCKED_TITLE : undefined}
//       onChange={(e) => {
//         // Numbers only: drop letters/symbols, keep digits, commas and one dot.
//         const raw = e.target.value;
//         let clean = raw.replace(/[^0-9.,]/g, "");
//         const firstDot = clean.indexOf(".");
//         if (firstDot > -1)
//           clean =
//             clean.slice(0, firstDot + 1) +
//             clean.slice(firstDot + 1).replace(/\./g, "");
//         if (clean !== raw) e.target.value = clean;
//         if (onLive) onLive(clean);
//       }}
//       onBeforeInput={(e) => {
//         if (e.data && /[^0-9.,]/.test(e.data)) e.preventDefault();
//       }}
//       onPaste={(e) => {
//         const t = (e.clipboardData?.getData("text") || "").trim();
//         if (/[^0-9.,]/.test(t)) e.preventDefault();
//       }}
//       onBlur={(e) => {
//         // An emptied field (or a lone "." / ",") becomes 0 instead of
//         // staying blank, so nothing downstream ever sees an empty value.
//         let committed = e.target.value;
//         if (parseAmount(committed) === "") committed = "0";
//         if (!controlled) {
//           e.target.value = fmtOrBlank(parseAmount(committed));
//         }
//         if (onCommit) onCommit(committed);
//       }}
//       onKeyDown={(e) => {
//         if (e.key === "Enter") e.currentTarget.blur();
//       }}
//       className={`h-[30px] w-full min-w-0 rounded border px-2.5 text-[12.5px] outline-none focus:border-[#0B7A75] ${className}`}
//       style={
//         locked
//           ? lockedStyle
//           : invalid
//             ? {
//                 ...fieldStyle(edited),
//                 borderColor: "#C0392B",
//                 background: "#FDECEA",
//                 color: "#7A1F14",
//               }
//             : fieldStyle(edited)
//       }
//       aria-invalid={invalid || undefined}
//     />
//   );
// }

// function CompRow({ label, current, children, diffNode, diffText, muted }) {
//   return (
//     <>
//       <Cell strong>{label}</Cell>
//       <Cell>
//         <ReadOnlyInput value={current} />
//       </Cell>
//       <Cell>{children}</Cell>
//       <Cell align="right">
//         {diffNode ?? (
//           <span style={{ color: muted ? MUTED : INK, fontSize: 12.5 }}>
//             {diffText}
//           </span>
//         )}
//       </Cell>
//     </>
//   );
// }

// function PayRow({
//   label,
//   floorAmount,
//   month,
//   floorCaptionPrefix,
//   diffValue,
//   instalmentSelect,
//   error,
//   children,
// }) {
//   const color = diffValue < 0 ? RED : diffValue > 0 ? GREEN : MUTED;
//   return (
//     <>
//       <Cell strong>{label}</Cell>
//       <Cell>
//         <div
//           style={{
//             display: "grid",
//             gridTemplateColumns: "minmax(0,1fr) 84px",
//             gap: 6,
//           }}
//         >
//           <ReadOnlyInput value={fmt(floorAmount)} />
//           <ReadOnlyInput value={month || "—"} />
//         </div>
//         <div
//           style={{
//             display: "grid",
//             gridTemplateColumns: "minmax(0,1fr) 84px",
//             gap: 6,
//             fontSize: 11.5,
//             color: MUTED,
//           }}
//         >
//           <span style={{ whiteSpace: "nowrap" }}>
//             {floorCaptionPrefix} to be Paid
//           </span>
//           <span style={{ whiteSpace: "nowrap" }}>
//             Month ({floorCaptionPrefix})
//           </span>
//         </div>
//       </Cell>
//       <Cell>
//         <div className="flex items-center gap-1.5">
//           {children}
//           {instalmentSelect}
//         </div>
//         <div
//           role={error ? "alert" : undefined}
//           style={{
//             fontSize: 11.5,
//             color: error ? RED : MUTED,
//             fontWeight: error ? 700 : 400,
//           }}
//         >
//           {error || `Preloaded · cannot be less than ${fmt(floorAmount)}`}
//         </div>
//       </Cell>
//       <Cell align="right">
//         <span style={{ color, fontWeight: 800, fontSize: 13 }}>
//           {signedNum(diffValue)}
//         </span>
//         <span style={{ color: MUTED, fontSize: 11.5 }}>vs to be paid</span>
//       </Cell>
//     </>
//   );
// }

// function HikeDiffInputs({
//   edited,
//   amountValue,
//   pctValue,
//   onLiveAmount,
//   onLivePct,
//   onHikeAmount,
//   onHikePct,
// }) {
//   const lab = { fontSize: 11.5, color: MUTED, textAlign: "right" };
//   return (
//     <div
//       style={{
//         width: "100%",
//         display: "flex",
//         flexDirection: "column",
//         gap: 2,
//       }}
//     >
//       <span style={lab}>Hike Amount</span>
//       <EditInput
//         value={amountValue}
//         onLive={onLiveAmount}
//         onCommit={onHikeAmount}
//         edited={edited}
//       />
//       <span style={lab}>Hike%</span>
//       <EditInput
//         value={pctValue}
//         onLive={onLivePct}
//         onCommit={onHikePct}
//         edited={edited}
//       />
//     </div>
//   );
// }

// /* ---- Detail-screen field table: Description | Previous year | This year | Diff ---- */
// const FIELD_COLS =
//   "minmax(150px,0.9fr) minmax(200px,1.2fr) minmax(280px,1.9fr) minmax(100px,0.6fr)";
// // One extra column per exception cycle, between Current and Proposed.
// const fieldCols = (excCount) =>
//   [
//     "minmax(150px,0.9fr)",
//     "minmax(200px,1.2fr)",
//     ...Array(excCount).fill("minmax(180px,1.1fr)"),
//     "minmax(280px,1.9fr)",
//     "minmax(100px,0.6fr)",
//   ].join(" ");

// function FieldHead({ children, right, exc }) {
//   return (
//     <div
//       style={{
//         background: exc ? "#FBF3E6" : "#F4F7FA",
//         color: exc ? EXCEPTION_NAME : MUTED,
//         fontWeight: 700,
//         fontSize: 11.5,
//         letterSpacing: ".04em",
//         textTransform: "uppercase",
//         padding: "11px 12px",
//         textAlign: right ? "right" : "left",
//         borderBottom: `1px solid ${LINE}`,
//         borderRight: right ? "none" : `1px solid ${LINE}`,
//       }}
//     >
//       {children}
//     </div>
//   );
// }

// function FieldCell({ children, label, right, last, exc }) {
//   return (
//     <div
//       style={{
//         background: exc ? EXCEPTION_ROW_BG : undefined,
//         display: "flex",
//         flexDirection: "column",
//         justifyContent: label ? "flex-start" : "center",
//         alignItems: right ? "flex-end" : "stretch",
//         gap: 3,
//         padding: label ? "8px 12px" : "6px 10px",
//         minWidth: 0,
//         fontSize: label ? 13 : 12.5,
//         lineHeight: label ? 1.2 : undefined,
//         fontWeight: label ? 700 : 400,
//         color: INK,
//         borderBottom: `1px solid ${LINE}`,
//         borderRight: last ? "none" : `1px solid ${LINE}`,
//       }}
//     >
//       {children}
//     </div>
//   );
// }

// const subNote = { fontSize: 10.5, color: MUTED, lineHeight: 1.3 };

// // Green / red signed difference with a small caption underneath.
// function DiffValue({ value, caption }) {
//   if (value === null || value === undefined) return null;
//   const color = value < 0 ? RED : value > 0 ? GREEN : MUTED;
//   return (
//     <>
//       <span style={{ color, fontWeight: 600, fontSize: 14.5 }}>
//         {signedNum(value)}
//       </span>
//       {caption ? <span style={subNote}>{caption}</span> : null}
//     </>
//   );
// }

// function FieldRow({ label, prev, children, diff, exc = [], hidePrev = false }) {
//   return (
//     <>
//       <FieldCell label>{label}</FieldCell>
//       <FieldCell>{hidePrev ? null : prev}</FieldCell>
//       {exc.map((node, i) => (
//         <FieldCell key={i} exc>
//           {hidePrev ? null : node}
//         </FieldCell>
//       ))}
//       <FieldCell>{children}</FieldCell>
//       <FieldCell right last>
//         {diff}
//       </FieldCell>
//     </>
//   );
// }

// function HistCell({ value, prev, exc = false }) {
//   const hasPrev = prev !== undefined && prev !== null;
//   const pct = hasPrev ? (prev ? ((value - prev) / prev) * 100 : 0) : null;
//   const color = pct === null ? MUTED : pct > 0 ? GREEN : pct < 0 ? RED : MUTED;
//   return (
//     <div
//       style={{
//         display: "flex",
//         flexDirection: "column",
//         justifyContent: "center",
//         textAlign: "right",
//         padding: "4px 6px",
//         lineHeight: 1.15,
//         borderRight: `1px solid ${LINE}`,
//         minWidth: 0,
//       }}
//     >
//       <div
//         style={{
//           color: exc ? EXCEPTION_TEXT : INK,
//           fontStyle: exc ? "italic" : undefined,
//         }}
//       >
//         {fmt(value)}
//       </div>
//       {pct !== null ? (
//         <div style={{ fontSize: 10.5, color, fontWeight: 600 }}>
//           {pct >= 0 ? "+" : "−"}
//           {Math.abs(pct).toFixed(2)}%
//         </div>
//       ) : null}
//     </div>
//   );
// }

// // Shared look of the text cells (cycle name / designation) in the history grid.
// const histTextCell = (extra = {}) => ({
//   display: "flex",
//   flexDirection: "column",
//   justifyContent: "center",
//   padding: "4px 6px",
//   lineHeight: 1.15,
//   overflowWrap: "anywhere",
//   borderRight: `1px solid ${LINE}`,
//   minWidth: 0,
//   ...extra,
// });

// // Column widths (percent) are state: see useColumnResize in the page.
// const histGrid = (widths) => widths.map((w) => `${w}%`).join(" ");

// /* ------------------------------------------------------------------
//    PAGE
//    ------------------------------------------------------------------ */
// // renderBeforeHistory(employee): optional block shown above the employee
// // history, used by cycle-specific screens (components/exceptional).
// export function DetailScreenPage({ onViewBudget, renderBeforeHistory, exceptionalMode = false, exceptionalData = {}, onExceptionalSave, onExceptionalSendForApproval, onExceptionalWithdraw, exceptionalRequests = [], exceptionalRequestStatus = "", exceptionalSaving = false, exceptionalSending = false, exceptionalWithdrawing = false } = {}) {
//   const {
//     rows: liveRows,
//     audit,
//     updateCell,
//     updateLinkedCells,
//     readOnlyCycle,
//   } = useAppraisal();
//   const cachedAudit = useDeferredValue(audit);
//   const budgetContext = useBudget();

//   // Detailed Screen reads the already-loaded Appraisal Sheet roster directly.
//   // Do not defer this data: the selected employee must resolve from the current
//   // in-memory rows immediately when the user navigates.
//   const cachedLiveRows = liveRows;
//   const currentCycleName = useCurrentCycleName() || CURRENT_CYCLE;
//   const {
//     currentUser,
//     isHR,
//     totals: budgetMasterTotals,
//     loading: budgetLoading,
//     error: budgetError,
//   } = budgetContext;
//   const catalystUser = useCatalystUser();
//   const { effectiveId, actualId } = useViewAs();

//   // Access rules (permissive when accessapi is unavailable): Access -> Fields tab,
//   // "Detailed Screen". Hidden = not drawn, Read = grey and not editable.
//   const access = useAccess();
//   const detailEditable =
//     access.canScreen("detailScreen", "edit") && !readOnlyCycle;
//   const hid = (key) => access.isHidden(key);
//   const canEditF = (key) => detailEditable && access.canEditField(key);
//   const hikeEditable = canEditF("hikeAmount") && canEditF("hikePct");
//   const titleEditable =
//     canEditF("newTitle") && canEditF("eligibleForPromotion");
//   const [blockedMsg, setBlockedMsg] = useState("");

//   const isCompManagerPreview =
//     effectiveId === "compmanager" && actualId === "teched";
//   const role = String(catalystUser?.role || "")
//     .trim()
//     .toLowerCase()
//     .replace(/[^a-z0-9]/g, "");
//   const isTechEd = role.includes("teched");

//   // The backend already scopes rows to what this login may see. Like the
//   // Appraisal Sheet, only Active + Eligible employees are listed here, so the
//   // count matches the sheet (not the whole employee master).
//   // Keep the employee order stable across ordinary field edits. The Appraisal
//   // Sheet roster is shared in memory; changing a salary/feedback field must not
//   // re-filter and re-sort the complete team before the next employee can render.
//   const rosterOrderKey = useMemo(
//     () =>
//       (cachedLiveRows || [])
//         .map((row) =>
//           [
//             row.id,
//             row.empId,
//             String(row.status || "")
//               .trim()
//               .toLowerCase(),
//             String(row.eligibility || "")
//               .trim()
//               .toLowerCase(),
//             row.compManagerDisplay || row.compManager || "",
//           ].join(":"),
//         )
//         .join("|"),
//     [cachedLiveRows],
//   );

//   const orderedEmployeeIds = useMemo(
//     () =>
//       (cachedLiveRows || [])
//         .filter(
//           (row) =>
//             String(row.status || "")
//               .trim()
//               .toLowerCase() === "active" &&
//             String(row.eligibility || "")
//               .trim()
//               .toLowerCase() === "eligible" &&
//             (!isCompManagerPreview ||
//               currentUserMatchesManager(
//                 row.compManagerDisplay || row.compManager,
//                 catalystUser,
//                 cachedLiveRows || [],
//               )),
//         )
//         .sort((a, b) =>
//           DETAIL_EMPLOYEE_COLLATOR.compare(
//             String(a.empId || ""),
//             String(b.empId || ""),
//           ),
//         )
//         .map((row) => row.id),
//     [rosterOrderKey, isCompManagerPreview, catalystUser],
//   );

//   const rows = useMemo(() => {
//     const byId = new Map((cachedLiveRows || []).map((row) => [row.id, row]));
//     return orderedEmployeeIds.map((id) => byId.get(id)).filter(Boolean);
//   }, [cachedLiveRows, orderedEmployeeIds]);
//   const isScopedToTeam = isTechEd || rows.length > 0;

//   // Budget summary shown beside the notice (same numbers as the Appraisal Sheet).
//   const budgetConsumed = useMemo(() => sumBudgetConsumed(rows), [rows]);
//   const budgetTargetPB = useMemo(() => sumTargetPB(rows), [rows]);
//   // Tech-Ed and Comp Manager logins: "Budget Allocated" is the Budget
//   // Distribution screen's "Updated Budget". Everyone else (HR) keeps the
//   // organisation Budget Master figure.
//   const distributionBudget = useDistributionBudget();
//   const { allocated: budgetAllocated, isEstimate: budgetIsEstimate } =
//     distributionBudget.applies
//       ? { allocated: distributionBudget.updatedBudget, isEstimate: false }
//       : resolveBudgetAllocated({
//           totals: budgetMasterTotals,
//           loading: budgetLoading,
//           error: budgetError,
//         });

//   const [index, setIndex] = useState(0);
//   const [search, setSearch] = useState("");
//   const [historyByEmpId, setHistoryByEmpId] = useState({});
//   const historyPromiseRef = useRef(new Map());

//   // Layout-only state (no effect on data)
//   const { notices: sharedNotices, dismissAll: dismissLiveNotices } =
//     useNotices();
//   // Tech-Ed viewing as Comp Manager: add the "Budget changed" notice (see notices.js).
//   const liveNotices = useMemo(
//     () => withPreviewBudgetNotice(sharedNotices, distributionBudget),
//     [sharedNotices, distributionBudget],
//   );
//   const [cardOpen, setCardOpen] = useState(true);
//   const [feedbackWidth, setFeedbackWidth] = useState(330);

//   // The side panel may grow only up to the divider between "Budget Allocated"
//   // and "Consumed" in the budget bar above. Measure it, and keep re-measuring
//   // when the window or the bar changes size.
//   const mainRef = useRef(null);
//   const allocatedRef = useRef(null);
//   const [panelMax, setPanelMax] = useState(720);
//   const hasEmployee = Boolean(
//     rows[Math.min(index, Math.max(rows.length - 1, 0))],
//   );
//   useLayoutEffect(() => {
//     const main = mainRef.current;
//     const cell = allocatedRef.current;
//     if (!main || !cell) return undefined;
//     const measure = () => {
//       const padRight = parseFloat(getComputedStyle(main).paddingRight) || 0;
//       const right = main.getBoundingClientRect().right - padRight;
//       const divider = cell.getBoundingClientRect().right;
//       const next = Math.max(PANEL_MIN_W, Math.floor(right - divider));
//       setPanelMax((prev) => (prev === next ? prev : next));
//     };
//     measure();
//     window.addEventListener("resize", measure);
//     let ro = null;
//     if (typeof ResizeObserver !== "undefined") {
//       ro = new ResizeObserver(measure);
//       ro.observe(main);
//       ro.observe(cell);
//     }
//     return () => {
//       window.removeEventListener("resize", measure);
//       if (ro) ro.disconnect();
//     };
//   }, [hasEmployee, cardOpen, liveNotices.length]);
//   const panelWidth = Math.max(PANEL_MIN_W, Math.min(feedbackWidth, panelMax));
//   const baselineRef = useRef({});

//   // What the user is typing right now (per employee), used only to show
//   // live values. Saving still happens on blur exactly as before.
//   const [draftState, setDraftState] = useState({ id: null });
//   // Whatever the CTC formula adds beyond Base + PB + RB, frozen per employee.
//   const ctcOffsetRef = useRef({});

//   useEffect(() => {
//     setIndex(0);
//     setSearch("");
//   }, [currentUser.name]);

//   // Open on the person selected in the Appraisal Sheet, and keep that
//   // selection in sync as the user moves between employees here.
//   const [selectionSynced, setSelectionSynced] = useState(false);

//   const sharedSelectedEmpId = getSelectedEmpId().toLowerCase();
//   const preferredIndex = sharedSelectedEmpId
//     ? rows.findIndex(
//         (row) =>
//           String(row.empId || "")
//             .trim()
//             .toLowerCase() === sharedSelectedEmpId,
//       )
//     : -1;

//   useEffect(() => {
//     if (selectionSynced || !rows.length) return;
//     if (preferredIndex > -1) setIndex(preferredIndex);
//     setSelectionSynced(true);
//   }, [rows, selectionSynced, preferredIndex]);

//   // Resolve the remembered employee during the first render with roster data.
//   // This avoids briefly loading history for row 1 before switching to the
//   // employee the user actually selected on the Appraisal Sheet.
//   const activeIndex = selectionSynced
//     ? index
//     : preferredIndex > -1
//       ? preferredIndex
//       : 0;
//   const baseEmployee = rows[Math.min(activeIndex, rows.length - 1)] || rows[0];
//   const exceptionalAppraisalRecord = useMemo(() => {
//     if (!exceptionalMode || !baseEmployee) return {};
//     const key = String(baseEmployee.empId || "").trim().toLowerCase();
//     return (exceptionalData.appraisal || []).find((record) => String(record.emp_id || "").trim().toLowerCase() === key) || {};
//   }, [exceptionalMode, exceptionalData.appraisal, baseEmployee?.empId]);
//   const exceptionalBonusRecords = useMemo(() => {
//     if (!exceptionalMode || !baseEmployee) return [];
//     const key = String(baseEmployee.empId || "").trim().toLowerCase();
//     return (exceptionalData.bonuses || []).filter((record) => String(record.emp_id || "").trim().toLowerCase() === key);
//   }, [exceptionalMode, exceptionalData.bonuses, baseEmployee?.empId]);
//   const exceptionalPBSummary = useMemo(() => exceptionalMode
//     ? getExceptionalBonusSummary({ ...baseEmployee, empId: baseEmployee?.empId, appraisalRecord: exceptionalAppraisalRecord, bonusRecords: exceptionalBonusRecords }, "PB")
//     : null, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalBonusRecords]);
//   const exceptionalRBSummary = useMemo(() => exceptionalMode
//     ? getExceptionalBonusSummary({ ...baseEmployee, empId: baseEmployee?.empId, appraisalRecord: exceptionalAppraisalRecord, bonusRecords: exceptionalBonusRecords }, "RB")
//     : null, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalBonusRecords]);
//   const exceptionalPBMonth = exceptionalPBSummary?.requestRecords[0]?.payment_month ||
//     exceptionalPBSummary?.annualRecords.find((record) => !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()))?.payment_month || baseEmployee?.monthPB || "";
//   const exceptionalRBMonth = exceptionalRBSummary?.requestRecords[0]?.payment_month ||
//     exceptionalRBSummary?.annualRecords.find((record) => !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()))?.payment_month || baseEmployee?.monthRB || "";
//   const employee = useMemo(() => {
//     if (!exceptionalMode || !baseEmployee) return baseEmployee;
//     return {
//       ...baseEmployee,
//       hikeAmount: Number(exceptionalAppraisalRecord.hike_amount) || 0,
//       hikePct: Number(exceptionalAppraisalRecord.hike_percentage) || 0,
//       targetPBNextYear: Number(exceptionalAppraisalRecord.target_pb_next_year) || 0,
//       newTitle: exceptionalAppraisalRecord.new_title || "",
//       allocatedPBAmount: Number(exceptionalPBSummary?.newAmount) || 0,
//       newRB: Number(exceptionalRBSummary?.newAmount) || 0,
//       monthPB: exceptionalPBMonth,
//       monthRB: exceptionalRBMonth,
//       retentionPeriodMonths: exceptionalRBSummary?.repay ? Number(exceptionalRBSummary?.retention) || 0 : 0,
//       repayIfLeaves: Boolean(exceptionalRBSummary?.repay),
//     };
//   }, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalPBSummary, exceptionalRBSummary, exceptionalPBMonth, exceptionalRBMonth]);
//   const currentExceptionalRequest = exceptionalMode
//     ? (exceptionalRequests || []).find((request) =>
//         String(request.emp_id || request.empId || "").trim().toLowerCase() === String(employee?.empId || "").trim().toLowerCase()
//       ) || {}
//     : {};
//   const currentExceptionalRequestStatus = String(currentExceptionalRequest.request_status || exceptionalRequestStatus || "");

//   useEffect(() => {
//     if (selectionSynced && employee?.empId) {
//       setSelectedEmpId(employee.empId);
//     }
//   }, [selectionSynced, employee?.empId]);
//   // The side panel reads many fields: blank the ones this login may not see.
//   const panelEmployee = useMemo(() => {
//     if (!employee) return employee;
//     const out = { ...employee };
//     PANEL_FIELDS.forEach((key) => {
//       if (access.isHidden(key)) out[key] = undefined;
//     });
//     return out;
//   }, [employee, access]);
//   const feedbackData = useEmployeeFeedback(employee?.empId);
//   // History columns: a column whose field is Hidden is not drawn, and the widths
//   // restart from the defaults whenever the set of columns changes.
//   const histShowDesignation = !hid("designation");
//   const histShown = HISTORY_COLUMNS.map((col, j) => ({
//     col,
//     slot: HIST_VAL_ORDER[j],
//   })).filter(({ col }) => !hid(HISTORY_COLUMN_FIELD[col.key]));
//   const histSig = `detail-history|${histShowDesignation ? "d" : "-"}|${histShown
//     .map(({ col }) => col.key)
//     .join(",")}`;
//   const histDefaults = useMemo(() => {
//     const lead = histShowDesignation ? [9, 10] : [9];
//     if (!histShown.length) return lead.map(() => 100 / lead.length);
//     const rest = 100 - lead.reduce((a, b) => a + b, 0);
//     return [...lead, ...histShown.map(() => rest / histShown.length)];
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [histSig]);
//   const {
//     widths: histWidths,
//     startResize: startHistResize,
//     reset: resetHistWidths,
//   } = useColumnResize(histDefaults, histSig);
//   const histGridRef = useRef(null);

//   // Measure + scale the compensation table so it fits one screen.
//   // Exceptional detail content is allowed to keep its natural height and scroll;
//   // the Annual fit-to-viewport observer remains unchanged.
//   const { boxRef, fitRef, scale, scrolls } = useFitScale(Boolean(employee));

//   // Remember each employee's values when first shown, so edits can be highlighted.
//   if (employee && !baselineRef.current[employee.id]) {
//     const snap = {};
//     EDIT_FIELDS.forEach((f) => {
//       snap[f] = employee[f];
//     });
//     baselineRef.current[employee.id] = snap;
//   }

//   const isEdited = (field) => {
//     if (!employee) return false;
//     const base = baselineRef.current[employee.id];
//     if (!base) return false;
//     return blankStr(base[field]) !== blankStr(employee[field]);
//   };

//   const loadHistory = useCallback(
//     (empId) => {
//       const employeeKey = String(empId || "").trim();
//       if (!employeeKey) return Promise.resolve([]);
//       const requestKey = `${employeeKey}::${normalizeYearKey(currentCycleName)}`;

//       const existing = historyPromiseRef.current.get(requestKey);
//       if (existing) return existing;

//       setHistoryByEmpId((prev) => ({
//         ...prev,
//         [employeeKey]: { loading: true, data: [], error: "" },
//       }));

//       const promise = prefetchDetailHistory(employeeKey, {
//         cycleName: currentCycleName,
//       });
//       historyPromiseRef.current.set(requestKey, promise);
//       promise
//         .then((data) => {
//           // Never keep an empty answer; ask the server again next time.
//           if (!data.length) {
//             historyPromiseRef.current.delete(requestKey);
//             detailHistoryPromises.delete(requestKey);
//           }
//           setHistoryByEmpId((prev) => ({
//             ...prev,
//             [employeeKey]: { loading: false, data, error: "" },
//           }));
//         })
//         .catch((error) => {
//           historyPromiseRef.current.delete(requestKey);
//           setHistoryByEmpId((prev) => ({
//             ...prev,
//             [employeeKey]: {
//               loading: false,
//               data: [],
//               error: error?.message || "Unable to load history.",
//             },
//           }));
//         });
//       return promise;
//     },
//     [currentCycleName],
//   );

//   const employeeAt = (offset) => {
//     const at = Math.min(activeIndex, rows.length - 1) + offset;
//     return at >= 0 && at < rows.length ? rows[at] : null;
//   };
//   const nextEmpId = String(employeeAt(1)?.empId || "").trim();
//   const prevEmpId = String(employeeAt(-1)?.empId || "").trim();
//   useEffect(() => {
//     if (!employee?.empId) return undefined;
//     let cancelled = false;
//     // Once this employee's history is in, preload the next and previous
//     // employees' history in the background so "Save & next" / "Previous"
//     // open without "Loading history…".
//     loadHistory(employee.empId)
//       .catch(() => {})
//       .then(() => {
//         if (cancelled) return;
//         [nextEmpId, prevEmpId].forEach((id) => {
//           if (id)
//             prefetchDetailHistory(id, {
//               background: true,
//               cycleName: currentCycleName,
//             }).catch(() => {});
//         });
//       });
//     return () => {
//       cancelled = true;
//     };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [employee?.empId, loadHistory]);

//   const empKey = employee ? String(employee.empId || "").trim() : "";
//   const historyState = historyByEmpId[empKey];
//   const historyRecords = historyState?.data || [];

//   // Older cycles only (the current one is the live card), exactly like the
//   // Appraisal Sheet: nothing is dropped or merged, newest first.
//   const priorCycles = useMemo(() => {
//     const legacyKey = normalizeYearKey(CURRENT_CYCLE);
//     const currentKey = normalizeYearKey(currentCycleName);
//     return historyRecords.filter(
//       (record) =>
//         !isCurrentYearRecord(record, currentCycleName) &&
//         !(
//           legacyKey !== currentKey &&
//           normalizeYearKey(record.cycleName) === legacyKey
//         ),
//     );
//   }, [historyRecords, currentCycleName]);

//   // Exception cycles are listed but are not "last year": every comparison below
//   // (history %, vs last year, flags) uses the last NORMAL cycle.
//   const normalPrior = useMemo(
//     () => priorCycles.filter((record) => !isExceptionRecord(record)),
//     [priorCycles],
//   );

//   // Exceptions newer than the last normal cycle (newest first). The latest
//   // one's New Base Pay is this cycle's Current Base Pay. No exception: null,
//   // and everything below behaves exactly as before.
//   const exceptionBase = useMemo(() => {
//     const last = normalPrior[0];
//     const at = last ? priorCycles.indexOf(last) : priorCycles.length;
//     const newer = priorCycles.slice(0, at).filter(isExceptionRecord);
//     return Number(newer[0]?.newBasePay) > 0
//       ? Number(newer[0].newBasePay)
//       : null;
//   }, [priorCycles, normalPrior]);

//   // The employee as the calculations should see it.
//   const calcEmployee = useMemo(() => {
//     if (!employee) return employee;
//     if (exceptionBase === null) return employee;
//     if (Number(employee.currentAnnualBasePay) === exceptionBase)
//       return employee;
//     return { ...employee, currentAnnualBasePay: exceptionBase };
//   }, [employee, exceptionBase]);

//   const derived = useMemo(() => {
//     if (!calcEmployee) return null;
//     return {
//       totalPB: totalOfPB(calcEmployee),
//       bonus: calcTotalBonus(calcEmployee),
//       newBase: newBaseSalary(calcEmployee),
//       totalCtc: totalCTCWithRewards(calcEmployee),
//     };
//   }, [calcEmployee]);

//   /* ---- live (while typing) values ----------------------------------- */
//   if (employee && derived && ctcOffsetRef.current[employee.id] === undefined) {
//     ctcOffsetRef.current[employee.id] = exceptionalMode
//       ? 0
//       : derived.totalCtc -
//         derived.newBase -
//         (Number(employee.allocatedPBAmount) || 0) -
//         (Number(employee.newRB) || 0);
//   }

//   const draft = employee && draftState.id === employee.id ? draftState : {};
//   const setDraft = (patch) =>
//     setDraftState((prev) => ({
//       ...(prev.id === employee.id ? prev : {}),
//       ...patch,
//       id: employee.id,
//     }));
//   const clearDraft = (keys) =>
//     setDraftState((prev) => {
//       if (prev.id !== employee.id) return prev;
//       const next = { ...prev };
//       keys.forEach((k) => {
//         delete next[k];
//       });
//       return next;
//     });

//   // Current base pay used by every hike calculation.
//   const baseNow =
//     toNum(calcEmployee?.currentAnnualBasePay) ||
//     (derived ? toNum(derived.newBase) - toNum(employee?.hikeAmount) : 0);

//   // Validation messages for the PB / RB proposed fields, plus a counter that
//   // remounts a field so a rejected value snaps back to the last good one.
//   const [hikeErr, setHikeErr] = useState("");
//   useEffect(() => {
//     setHikeErr("");
//     setBlockedMsg("");
//   }, [employee?.id]);
//   const HIKE_MAX_MSG = "Hike % cannot exceed 100%.";
//   const HIKE_EMPTY_MSG =
//     "The hike cannot be empty. Enter 0 if you want no hike. Not saved.";
//   const [payErr, setPayErr] = useState({ pb: "", rb: "" });
//   const [payReset, setPayReset] = useState({ pb: 0, rb: 0 });
//   useEffect(() => {
//     setPayErr({ pb: "", rb: "" });
//   }, [employee?.id]);

//   // Proposed PB / RB start from the Appraisal Sheet's "PB to be Paid" /
//   // "RB to be Paid" until a value has been entered for this employee.
//   const proposedPB = !employee
//     ? 0
//     : isBlank(employee.allocatedPBAmount)
//       ? hid("pbToBePaid")
//         ? 0
//         : employee.pbToBePaid
//       : employee.allocatedPBAmount;
//   const proposedRB = !employee
//     ? 0
//     : isBlank(employee.newRB)
//       ? hid("rbToBePaid")
//         ? 0
//         : employee.rbToBePaid
//       : employee.newRB;
//   const livePB = !employee
//     ? 0
//     : draft.pbStr !== undefined
//       ? draftNum(draft.pbStr)
//       : Number(proposedPB) || 0;
//   const liveRB = !employee
//     ? 0
//     : draft.rbStr !== undefined
//       ? draftNum(draft.rbStr)
//       : Number(proposedRB) || 0;
//   const liveBase =
//     !employee || !derived
//       ? 0
//       : draft.baseStr !== undefined
//         ? draftNum(draft.baseStr)
//         : derived.newBase;
//   const liveCtc =
//     employee && derived
//       ? liveBase + livePB + liveRB + (ctcOffsetRef.current[employee.id] || 0)
//       : 0;

//   // Live figures for the "Apr-26 ★" row in Employee History.
//   const liveHist =
//     employee && derived
//       ? {
//           pbTotal:
//             derived.totalPB +
//             (livePB - (Number(employee.allocatedPBAmount) || 0)),
//           rb: liveRB,
//           bonus:
//             derived.bonus +
//             (livePB - (Number(employee.allocatedPBAmount) || 0)) +
//             (liveRB - (Number(employee.newRB) || 0)),
//           hike:
//             draft.baseStr !== undefined
//               ? liveBase - baseNow
//               : Number(employee.hikeAmount) || 0,
//           tpb:
//             draft.tpbStr !== undefined
//               ? draftNum(draft.tpbStr)
//               : Number(employee.targetPBNextYear) || 0,
//         }
//       : null;

//   /* ---- PB / RB "to be paid" floors + payment month ------------------- */
//   const payFloors = useMemo(() => {
//     if (!employee) return null;
//     const pbFloor = exceptionalMode || hid("pbToBePaid") ? 0 : Number(employee.pbToBePaid) || 0;
//     const rbFloor = exceptionalMode || hid("rbToBePaid") ? 0 : Number(employee.rbToBePaid) || 0;
//     return {
//       pbFloor,
//       pbMonth: hid("monthPB") ? "" : employee.monthPB || employee.pbMonth || "",
//       pbTarget: exceptionalMode || hid("targetPBAllocatedForMay")
//         ? 0
//         : Number(employee.targetPBAllocatedForMay) || 0,
//       rbFloor,
//       rbMonth: hid("monthRB") ? "" : employee.monthRB || employee.rbMonth || "",
//       pbDiff: (Number(proposedPB) || 0) - pbFloor,
//       rbDiff: (Number(proposedRB) || 0) - rbFloor,
//     };
//     // eslint-disable-next-line react-hooks/exhaustive-deps
//   }, [employee, access, exceptionalMode]);

//   /* ---- Total CTC with Rewards vs last cycle's CTC (moves while typing) */
//   const ctcCompare = useMemo(() => {
//     if (!employee || !derived) return null;
//     const lastCycle = normalPrior[0];
//     const lastCtc = lastCycle
//       ? lastCycle.newBasePay +
//         lastCycle.performanceBonus +
//         lastCycle.retentionBonus
//       : 0;
//     const pct = lastCtc ? ((liveCtc - lastCtc) / lastCtc) * 100 : 0;
//     // Current column: the last cycle's CTC, or (no earlier cycle) the sheet's current base pay.
//     const currentCtc =
//       lastCtc || Number(calcEmployee?.currentAnnualBasePay) || 0;
//     return { lastCtc, currentCtc, pct };
//   }, [employee, derived, normalPrior, liveCtc, calcEmployee]);

//   const handleSearch = (value) => {
//     setSearch(value);
//     const q = value.trim().toLowerCase();
//     if (!q) return;
//     const found = rows.findIndex(
//       (row) =>
//         (!hid("name") &&
//           String(row.name || "")
//             .toLowerCase()
//             .startsWith(q)) ||
//         String(row.empId || "").toLowerCase() === q,
//     );
//     if (found > -1) setIndex(found);
//   };

//   // Second safeguard behind the locked inputs: a field this login may not edit is
//   // never sent to the store (the store and the server check it again).
//   const refuseLocked = (keys) => {
//     const bad = keys.filter((key) => !canEditF(key));
//     if (!bad.length) return false;
//     setBlockedMsg(
//       `${bad.map((key) => EDIT_FIELD_LABEL[key] || key).join(", ")} cannot be changed with your access. Not saved.`,
//     );
//     return true;
//   };
//   const saveExceptionalBonus = (record) => {
//     if (!exceptionalMode || !employee || typeof onExceptionalSave !== "function") return;
//     Promise.resolve(onExceptionalSave("BONUS", { emp_id: employee.empId, ...record }))
//       .catch((error) => console.error("[Exceptional detail] Bonus save failed:", error));
//   };
//   const exceptionalAggregateRecord = (overrides = {}) => {
//     const pbNew = Number(overrides.pb_new_amount ?? exceptionalPBSummary?.newAmount) || 0;
//     const rbNew = Number(overrides.rb_new_amount ?? exceptionalRBSummary?.newAmount) || 0;
//     const pbCommitted = Number(exceptionalPBSummary?.committed) || 0;
//     const rbCommitted = Number(exceptionalRBSummary?.committed) || 0;
//     const pbAnnual = Number(exceptionalPBSummary?.annual) || 0;
//     const rbAnnual = Number(exceptionalRBSummary?.annual) || 0;
//     const pbPaid = Number(exceptionalPBSummary?.paid) || 0;
//     const rbPaid = Number(exceptionalRBSummary?.paid) || 0;
//     const pbDue = Number(exceptionalPBSummary?.due) || 0;
//     const rbDue = Number(exceptionalRBSummary?.due) || 0;
//     const pbDelta = Math.max(0, pbPaid + pbNew - (pbCommitted + pbAnnual));
//     const rbDelta = Math.max(0, rbPaid + rbNew - (rbCommitted + rbAnnual));
//     const hike = Number(overrides.hike_amount ?? exceptionalAppraisalRecord.hike_amount) || 0;
//     const record = {
//       emp_id: employee.empId, record_type: "CONSOLIDATED", bonus_type: "PB/RB", source: "Exceptional request",
//       pb_new_amount: pbNew, pb_delta: pbDelta,
//       rb_new_amount: rbNew, rb_delta: rbDelta,
//       total_to_be_paid_this_fy: pbCommitted + rbCommitted,
//       total_paid_amount: pbPaid + rbPaid,
//       total_new_bonus: pbNew + rbNew,
//       total_bonus_delta: pbDelta + rbDelta,
//       hike_amount: hike,
//       budget_delta: hike + pbDelta + rbDelta,
//     };
//     if (exceptionalPBSummary?.hasCommittedSource) record.pb_committed_this_fy = pbCommitted;
//     if (exceptionalPBSummary?.hasAnnualSource) record.pb_annual_amount = pbAnnual;
//     if (exceptionalPBSummary?.hasPaidSource) record.pb_paid_amount = pbPaid;
//     if (exceptionalPBSummary?.hasDueSource) record.pb_due_amount = pbDue;
//     if (exceptionalRBSummary?.hasCommittedSource) record.rb_committed_this_fy = rbCommitted;
//     if (exceptionalRBSummary?.hasAnnualSource) record.rb_annual_amount = rbAnnual;
//     if (exceptionalRBSummary?.hasPaidSource) record.rb_paid_amount = rbPaid;
//     if (exceptionalRBSummary?.hasDueSource) record.rb_due_amount = rbDue;
//     return record;
//   };
//   const saveExceptionalAggregate = (overrides = {}, monthOverrides = {}) => {
//     const records = [];
//     const split = (amount, count) => {
//       const cents = Math.round((Number(amount) || 0) * 100);
//       const base = Math.floor(cents / Math.max(1, count));
//       const remainder = cents - base * Math.max(1, count);
//       return Array.from({ length: Math.max(1, count) }, (_, index) =>
//         (base + (index === Math.max(1, count) - 1 ? remainder : 0)) / 100
//       );
//     };
//     const appendSchedule = (kind, summary, amount) => {
//       const existing = summary?.requestRecords || [];
//       const count = Math.max(1, existing.length);
//       const shares = split(amount, count);
//       if (existing.length) {
//         existing.forEach((record, index) => records.push({
//           emp_id: employee.empId, record_type: kind, bonus_type: kind,
//           source: record.source || "Exceptional request",
//           installment_no: Number(record.installment_no || index + 1),
//           payment_month: index === 0 && monthOverrides[kind] !== undefined ? monthOverrides[kind] : record.payment_month || "",
//           installment_amount: shares[index], new_request_amount: shares[index],
//           payment_status: record.payment_status || "Pending",
//           retention_period_months: kind === "RB"
//             ? Number(overrides.rb_retention_period_months ?? record.retention_period_months ?? summary?.retention) || 0
//             : 0,
//           repay_if_leaves: kind === "RB"
//             ? (overrides.rb_repay_if_leaves !== undefined
//                 ? Boolean(overrides.rb_repay_if_leaves)
//                 : record.repay_if_leaves === true || String(record.repay_if_leaves).toLowerCase() === "true" || Boolean(summary?.repay))
//             : false,
//         }));
//       } else if (amount > 0) {
//         const defaultMonth = summary?.annualRecords?.find((record) =>
//           !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) && record.payment_month
//         )?.payment_month || baseEmployee?.[kind === "PB" ? "monthPB" : "monthRB"] || "";
//         records.push({
//           emp_id: employee.empId, record_type: kind, bonus_type: kind, source: "Exceptional request",
//           installment_no: 1, payment_month: monthOverrides[kind] ?? defaultMonth,
//           installment_amount: amount, new_request_amount: amount, payment_status: "Pending",
//           retention_period_months: kind === "RB"
//             ? Number(overrides.rb_retention_period_months ?? summary?.retention) || 0
//             : 0,
//           repay_if_leaves: kind === "RB"
//             ? (overrides.rb_repay_if_leaves !== undefined ? Boolean(overrides.rb_repay_if_leaves) : Boolean(summary?.repay))
//             : false,
//         });
//       }
//     };
//     if (overrides.pb_new_amount !== undefined) appendSchedule("PB", exceptionalPBSummary, Number(overrides.pb_new_amount) || 0);
//     if (overrides.rb_new_amount !== undefined) appendSchedule("RB", exceptionalRBSummary, Number(overrides.rb_new_amount) || 0);
//     records.push(exceptionalAggregateRecord(overrides));
//     saveExceptionalBonus({ records });
//   };
//   const saveExceptionalMonth = (kind, month, amount) => {
//     const field = kind === "PB" ? "pb_new_amount" : "rb_new_amount";
//     saveExceptionalAggregate({ [field]: Number(amount) || 0 }, { [kind]: month });
//   };
//   const saveExceptionalRepay = (months) => {
//     saveExceptionalAggregate({
//       rb_new_amount: Number(liveRB) || 0,
//       rb_retention_period_months: Number(months) || 0,
//       rb_repay_if_leaves: Number(months) > 0,
//     });
//   };
//   const commit = (field, value) => {
//     const current = isBlank(employee[field]) ? "" : String(employee[field]);
//     if (current === (isBlank(value) ? "" : String(value))) return;
//     if (refuseLocked([field])) return;
//     if (blockedMsg) setBlockedMsg("");
//     if (exceptionalMode) {
//       if (field === "allocatedPBAmount" || field === "newRB") {
//         const bonusField = field === "allocatedPBAmount" ? "pb_new_amount" : "rb_new_amount";
//         saveExceptionalAggregate({ [bonusField]: Number(value) || 0 });
//         return;
//       }
//       const fieldMap = {
//         hikeAmount: "hike_amount", hikePct: "hike_percentage",
//         newBaseSalary: "new_base_salary", targetPBNextYear: "target_pb_next_year", newTitle: "new_title",
//       };
//       if (fieldMap[field]) {
//         Promise.resolve(onExceptionalSave?.("APPRAISAL", { emp_id: employee.empId, [fieldMap[field]]: value }))
//           .catch((error) => console.error("[Exceptional detail] Appraisal save failed:", error));
//       }
//       if (field === "hikeAmount") saveExceptionalAggregate({ hike_amount: Number(value) || 0 });
//       return;
//     }
//     updateCell(employee.id, field, value, "Detail screen edit");
//   };
//   const commitLinked = async (fields) => {
//     if (refuseLocked(Object.keys(fields))) return;
//     if (blockedMsg) setBlockedMsg("");
//     if (exceptionalMode) {
//       const appraisalFields = {};
//       const bonusFields = {};
//       const fieldMap = {
//         hikeAmount: "hike_amount", hikePct: "hike_percentage",
//         targetPBNextYear: "target_pb_next_year", newTitle: "new_title",
//       };
//       Object.entries(fields).forEach(([key, value]) => {
//         if (fieldMap[key]) appraisalFields[fieldMap[key]] = value;
//         if (key === "allocatedPBAmount") bonusFields.pb_new_amount = Number(value) || 0;
//         if (key === "newRB") bonusFields.rb_new_amount = Number(value) || 0;
//       });
//       if (fields.hikeAmount !== undefined && fields.hikeAmount !== null) {
//         appraisalFields.new_base_salary = (Number(baseNow) || 0) + (Number(fields.hikeAmount) || 0);
//       }
//       try {
//         if (Object.keys(appraisalFields).length) {
//           await onExceptionalSave?.("APPRAISAL", { emp_id: employee.empId, ...appraisalFields });
//         }
//         if (Object.keys(bonusFields).length || appraisalFields.hike_amount !== undefined) {
//           await saveExceptionalAggregate({
//             ...bonusFields,
//             ...(appraisalFields.hike_amount !== undefined ? { hike_amount: appraisalFields.hike_amount } : {}),
//           });
//         }
//       } catch (error) {
//         console.error("[Exceptional detail] Save failed:", error);
//       }
//       return;
//     }
//     updateLinkedCells(employee.id, fields, "Detail screen edit");
//   };

//   const handleNewBasePayChange = (raw) => {
//     const value = parseAmount(raw);
//     // Left empty: nothing is saved (the hike columns need a number) and the
//     // value goes back to the stored one - same rule as the grid.
//     if (value === "") {
//       setHikeErr(HIKE_EMPTY_MSG);
//       return;
//     }
//     if (value === derived.newBase) return;
//     const hike = value - baseNow;
//     const pct = hikePctFromAmount(baseNow, hike);
//     commitLinked({ hikeAmount: hike, hikePct: pct });
//   };

//   /* Hike Amount and Hike% are linked inputs. Editing either one
//      recalculates the other off currentAnnualBasePay. */
//   const handleHikeAmountChange = (raw) => {
//     const hike = parseAmount(raw);
//     if (hike === "") {
//       setHikeErr(HIKE_EMPTY_MSG);
//       return;
//     }
//     const base = baseNow;
//     if (base && (Number(hike) / base) * 100 > 100) {
//       setHikeErr(HIKE_MAX_MSG + " Not saved.");
//       return;
//     }
//     setHikeErr("");
//     const pct = hikePctFromAmount(base, hike);
//     commitLinked({ hikeAmount: hike, hikePct: pct });
//   };
//   const handleHikePctChange = (raw) => {
//     const pctRaw = parseAmount(raw);
//     if (pctRaw === "") {
//       setHikeErr(HIKE_EMPTY_MSG);
//       return;
//     }
//     if (Number(pctRaw) > 100) {
//       setHikeErr(HIKE_MAX_MSG + " Not saved.");
//       return;
//     }
//     setHikeErr("");
//     const base = baseNow;
//     const pct = roundPct(Number(pctRaw));
//     const hike = hikeAmountFromPct(base, pct);
//     commitLinked({ hikeAmount: hike, hikePct: pct });
//   };

//   /* Live linking while typing (display only) */
//   const HIKE_DRAFT_KEYS = ["baseStr", "hikeStr", "pctStr"];
//   const liveHikeAmount = (raw) => {
//     const hike = draftNum(raw);
//     const pct = baseNow ? (hike / baseNow) * 100 : 0;
//     setHikeErr(pct > 100 ? HIKE_MAX_MSG : "");
//     setDraft({
//       hikeStr: raw,
//       pctStr: pct.toFixed(2),
//       baseStr: fmt(baseNow + hike),
//     });
//   };
//   const liveHikePct = (raw) => {
//     const pct = draftNum(raw);
//     setHikeErr(pct > 100 ? HIKE_MAX_MSG : "");
//     const hike = hikeAmountFromPct(baseNow, roundPct(pct));
//     setDraft({ pctStr: raw, hikeStr: fmt(hike), baseStr: fmt(baseNow + hike) });
//   };
//   const liveNewBasePay = (raw) => {
//     const hike = draftNum(raw) - baseNow;
//     const pct = baseNow ? (hike / baseNow) * 100 : 0;
//     setDraft({ baseStr: raw, hikeStr: fmt(hike), pctStr: pct.toFixed(2) });
//   };

//   const handleNewTitleChange = (value) => {
//     const changed = value !== employee.designation;
//     // Same rule as the grid: promotion "No" clears New Title.
//     commitLinked(
//       changed
//         ? { newTitle: value, eligibleForPromotion: "Yes" }
//         : { eligibleForPromotion: "No", newTitle: null },
//     );
//   };

//   const scopeLabel = isHR
//     ? "All employees"
//     : isScopedToTeam
//       ? `${currentUser.name}'s team`
//       : "No assigned team";

//   const handleViewBudget = useCallback(() => {
//     if (typeof onViewBudget === "function") onViewBudget();
//     else {
//       // Same in-app navigation the top menu uses (no page reload).
//       window.history.pushState({}, "", BUDGET_PATH);
//       window.dispatchEvent(new PopStateEvent("popstate"));
//     }
//   }, [onViewBudget]);
//   const panelLive = useMemo(
//     () => ({ pb: livePB, rb: liveRB }),
//     [livePB, liveRB],
//   );
//   const panelBudget = useMemo(
//     () => ({ allocated: budgetAllocated, used: budgetConsumed }),
//     [budgetAllocated, budgetConsumed],
//   );
//   const closePanel = useCallback(() => setCardOpen(false), []);

//   // Change the selected employee immediately. Blur commits the field being
//   // left in the same click; supplementary history is loaded by the employee
//   // effect after the next employee has rendered.
//   const goTo = (next) => {
//     const nextIndex = Math.max(0, Math.min(rows.length - 1, next));
//     setIndex(nextIndex);
//     setSearch("");

//     const activeElement = document.activeElement;
//     if (activeElement && typeof activeElement.blur === "function") {
//       activeElement.blur();
//     }
//   };
//   const safeIndex = Math.min(index, Math.max(rows.length - 1, 0));

//   const cols = [
//     "minmax(0,2.25fr)",
//     cardOpen && `minmax(${PANEL_MIN_W}px, ${panelWidth}px)`,
//     !cardOpen && "30px",
//   ]
//     .filter(Boolean)
//     .join(" ");

//   // Title options: always include the current designation.
//   const titleOptions = useMemo(() => {
//     const list = Array.isArray(NEW_TITLES) ? [...NEW_TITLES] : [];
//     const names = list.map((t) =>
//       typeof t === "string" ? t : (t?.value ?? t?.label),
//     );
//     if (employee?.designation && !names.includes(employee.designation)) {
//       list.unshift(employee.designation);
//     }
//     return list;
//   }, [employee?.designation]);

//   const targetPBCurrent =
//     employee?.currentTargetPB ??
//     baselineRef.current[employee?.id]?.targetPBNextYear;

//   return (
//     <div
//       className="ds-root"
//       style={{
//         fontFamily: FONT,
//         background: "#F4F7F7",
//         color: "#1F2F3D",
//         fontSize: "13px",
//       }}
//     >
//       <style>{DS_CSS}</style>

//       {/* ============ SCREEN 1 - fits one viewport, no scrolling ============ */}
//       <div className="ds-screen">
//         <div
//           className="flex flex-col gap-2"
//           style={{ padding: "0 12px 0", minWidth: 0 }}
//         >
//           {/* Notice (half width) + budget summary bar beside it */}
//           <div className="flex items-stretch gap-2">
//             {/* Always shown: notices scroll here, or "No new notices". */}
//             <div className="w-[calc(50%-4px)] min-w-0">
//               <BudgetBanner
//                 notices={liveNotices}
//                 onGotIt={dismissLiveNotices}
//                 onViewBudget={handleViewBudget}
//               />
//             </div>
//             <BudgetStatsBar
//               className="ml-auto w-[calc(50%-4px)]"
//               allocated={budgetAllocated}
//               consumed={budgetConsumed}
//               targetPB={budgetTargetPB}
//               isEstimate={budgetIsEstimate}
//               allocatedRef={allocatedRef}
//             />
//           </div>
//         </div>

//         {!employee ? (
//           <div className="p-6 text-sm text-slate-500">
//             No employees are visible for this login.
//           </div>
//         ) : (
//           <div className="ds-main" ref={mainRef} style={{ "--ds-cols": cols }}>
//             {/* LEFT - Compensation input */}
//             <section
//               className="ds-card ds-left"
//               aria-label="Compensation input"
//             >
//               <div
//                 className="flex shrink-0 items-center justify-between gap-2 border-b px-2.5 py-1"
//                 style={{ borderColor: NAVY, background: NAVY }}
//               >
//                 <div
//                   className="min-w-0 flex-1 text-[13.5px] leading-snug"
//                   style={{ color: "#fff" }}
//                 >
//                   <div className="truncate">
//                     {!hid("name") && (
//                       <>
//                         <b
//                           className="text-[14px]"
//                           style={{ color: "#fff", letterSpacing: "-.01em" }}
//                         >
//                           {employee.name}
//                         </b>{" "}
//                         ·{" "}
//                       </>
//                     )}
//                     <span className="font-bold" style={{ color: "#7CE0C3" }}>
//                       {employee.empId ?? "—"}
//                     </span>
//                     {hid("designation")
//                       ? ""
//                       : ` · ${dash(employee.designation)}`}
//                     {employee.band ? ` · ${employee.band}` : ""}
//                   </div>
//                   <div className="truncate" style={{ color: "#BCCCDC" }}>
//                     {[
//                       hid("totalExperience")
//                         ? null
//                         : yrs(employee.totalExperience),
//                       hid("wissenExperience")
//                         ? null
//                         : `${yrs(employee.wissenExperience)} here`,
//                       hid("reportingManager")
//                         ? null
//                         : `Reports to ${dash(employee.reportingManager)}`,
//                     ]
//                       .filter(Boolean)
//                       .join(" · ")}
//                   </div>
//                 </div>
//                 <div className="flex shrink-0 items-center gap-1.5">
//                   <input
//                     type="text"
//                     value={search}
//                     onChange={(e) => handleSearch(e.target.value)}
//                     onKeyDown={(e) => {
//                       if (e.key !== "Enter") return;
//                       e.preventDefault();
//                       // Move the cursor to the first editable cell of the
//                       // (now selected) employee once the panel has rendered.
//                       setTimeout(() => {
//                         const box = boxRef.current;
//                         if (!box) return;
//                         const first = box.querySelector(
//                           "input:not([disabled]):not([readonly]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]):not([readonly])",
//                         );
//                         if (first) {
//                           first.focus();
//                           if (
//                             typeof first.select === "function" &&
//                             first.tagName !== "SELECT"
//                           )
//                             first.select();
//                         }
//                       }, 60);
//                     }}
//                     placeholder="Search name or ID"
//                     aria-label="Search your team"
//                     title="Search your team by name or employee ID"
//                     className="h-[30px] w-[210px] rounded-md border px-2.5 text-[13px] outline-none focus:border-[#7CE0C3]"
//                     style={{
//                       borderColor: "rgba(255,255,255,.35)",
//                       background: "rgba(255,255,255,.95)",
//                       color: INK,
//                     }}
//                   />
//                   <NotesButton employee={employee} />
//                 </div>
//               </div>

//               {(blockedMsg || !detailEditable) && (
//                 <div
//                   role={blockedMsg ? "alert" : "status"}
//                   className="shrink-0 px-3 py-1.5 text-[13px] font-semibold"
//                   style={{
//                     background: blockedMsg ? "#FDECEA" : SOFT,
//                     color: blockedMsg ? RED : MUTED,
//                     borderBottom: `1px solid ${LINE}`,
//                   }}
//                 >
//                   {blockedMsg ||
//                     "View only: you can see this screen but not change anything on it."}
//                 </div>
//               )}

//               {/* Table area: takes all leftover height; content is scaled to fit it */}
//               <div
//                 className="ds-panel-scroll"
//                 ref={boxRef}
//                 style={{
//                   overflow:
//                     scrolls || scale <= FIT_MIN + 0.001 ? "auto" : "hidden",
//                 }}
//               >
//                 <div
//                   className="ds-fit"
//                   ref={fitRef}
//                   style={{
//                     transform: `scale(${scale})`,
//                     width: `${100 / scale}%`,
//                   }}
//                 >
//                   {(() => {
//                     const last = normalPrior[0];
//                     // Exception cycles NEWER than the current (last normal)
//                     // cycle, oldest first: each gets its own column between
//                     // Current and Proposed. Older exceptions (before the last
//                     // normal cycle) are already baked into it: no column.
//                     const lastAt = last
//                       ? priorCycles.indexOf(last)
//                       : priorCycles.length;
//                     const excRecs = priorCycles
//                       .slice(0, lastAt)
//                       .filter(isExceptionRecord)
//                       .reverse();
//                     const excVal = (v) => fmt(v); // preserve numeric zero as 0, not a missing-value dash
//                     const excEach = (render) =>
//                       excRecs.map((rec, i) => (
//                         <Fragment key={`${rec.cycleName}-${i}`}>
//                           {render(rec)}
//                         </Fragment>
//                       ));
//                     const dashPrev = (v) => fmt(v); // no earlier-cycle value = 0, never a dash
//                     const lastHikePct =
//                       last && last.basePay
//                         ? ((last.hikeAmount / last.basePay) * 100).toFixed(1)
//                         : null;
//                     // "Current" cell of Target PB for Next Year = the Target PB allocated
//                     // (sheet: Target PB Allocated for May).
//                     const prevTPB = hid("targetPBAllocatedForMay")
//                       ? 0
//                       : Number(employee.targetPBAllocatedForMay) || 0;
//                     const vsLast = (live, prev) => (last ? live - prev : null);
//                     // Red floor alert (value is still accepted): this year's PB / RB
//                     // below the "PB / RB to be Paid" amount. Same as the Appraisal
//                     // Sheet: the limit AND the figure in the message are the
//                     // "to be Paid" amount, never last year's PB / RB.
//                     const pbLimit = payFloors.pbFloor;
//                     const rbLimit = payFloors.rbFloor;
//                     const pbLow = livePB < pbLimit;
//                     const rbLow = liveRB < rbLimit;
//                     const pbLowMsg = `PB to be Paid (${fmt(pbLimit)})`;
//                     const rbLowMsg = `RB to be Paid (${fmt(rbLimit)})`;
//                     // "to be Paid" / target notes: only the figures this login may see.
//                     const pbNote = exceptionalMode
//                       ? (payFloors.pbMonth ? `Scheduled for ${payFloors.pbMonth}` : "Select a payment month")
//                       : [
//                           hid("pbToBePaid")
//                             ? null
//                             : `PB to be Paid ${fmt(payFloors.pbFloor)}${payFloors.pbMonth ? ` · ${payFloors.pbMonth}` : ""}`,
//                           hid("targetPBAllocatedForMay")
//                             ? null
//                             : `Target PB set ${fmt(payFloors.pbTarget)}`,
//                         ].filter(Boolean).join(" · ");
//                     const rbNote = exceptionalMode
//                       ? (payFloors.rbMonth ? `Scheduled for ${payFloors.rbMonth}` : "Select a payment month")
//                       : hid("rbToBePaid")
//                         ? ""
//                         : `RB to be Paid ${fmt(payFloors.rbFloor)}${payFloors.rbMonth ? ` · ${payFloors.rbMonth}` : ""}`;
//                     const naBox = (
//                       <div
//                         style={{
//                           border: "1px dashed #AEBBC9",
//                           background: "#D3DBE4",
//                           color: "#1F2937",
//                           borderRadius: 4,
//                           padding: "4px 8px",
//                           fontSize: 12.5,
//                         }}
//                       >
//                         n/a this cycle
//                       </div>
//                     );
//                     const lab = { ...subNote, textAlign: "center" };
//                     return (
//                       <div
//                         className="grid text-[12.5px]"
//                         style={{
//                           gridTemplateColumns: fieldCols(excRecs.length),
//                         }}
//                       >
//                         <FieldHead>Description</FieldHead>
//                         <FieldHead>Current</FieldHead>
//                         {excRecs.map((rec, i) => (
//                           <FieldHead key={`h-${rec.cycleName}-${i}`} exc>
//                             {rec.cycleName}
//                           </FieldHead>
//                         ))}
//                         <FieldHead>Proposed</FieldHead>
//                         <FieldHead right>Diff</FieldHead>

//                         {/* New Base Pay + hike inputs */}
//                         {!(
//                           hid("hikeAmount") &&
//                           hid("hikePct") &&
//                           hid("newBaseSalary")
//                         ) && (
//                           <FieldRow
//                             label="Base Pay"
//                             hidePrev={hid("newBaseSalary")}
//                             exc={excEach((rec) => (
//                               <>
//                                 <div style={{ width: "100%" }}>
//                                   <ReadOnlyInput value={fmt(rec.newBasePay)} />
//                                 </div>
//                                 <span style={subNote}>
//                                   Exceptional {rec.hikeAmount >= 0 ? "+" : "−"}
//                                   {fmt(Math.abs(rec.hikeAmount))}
//                                 </span>
//                               </>
//                             ))}
//                             prev={
//                               <>
//                                 <div style={{ width: "100%" }}>
//                                   <ReadOnlyInput
//                                     value={fmt(
//                                       last
//                                         ? last.newBasePay
//                                         : calcEmployee?.currentAnnualBasePay,
//                                     )}
//                                   />
//                                 </div>
//                                 {last && (
//                                   <span style={subNote}>
//                                     Cycle hike {fmt(last.hikeAmount)}
//                                     {lastHikePct !== null
//                                       ? ` · ${lastHikePct}%`
//                                       : ""}
//                                   </span>
//                                 )}
//                               </>
//                             }
//                           >
//                             <div
//                               className="flex items-start gap-2"
//                               key={`${employee.id}-hike`}
//                             >
//                               {!hid("newBaseSalary") && (
//                                 <div style={{ width: "36%", minWidth: 100 }}>
//                                   <ReadOnlyInput
//                                     key={`${employee.id}-newBase`}
//                                     value={
//                                       draft.baseStr ?? fmt(derived.newBase)
//                                     }
//                                     bold
//                                   />
//                                 </div>
//                               )}
//                               {!hid("hikeAmount") && (
//                                 <div className="flex min-w-0 flex-1 flex-col gap-0.5">
//                                   <EditInput
//                                     value={
//                                       draft.hikeStr ?? fmt(employee.hikeAmount)
//                                     }
//                                     onLive={liveHikeAmount}
//                                     onCommit={(v) => {
//                                       handleHikeAmountChange(v);
//                                       clearDraft(HIKE_DRAFT_KEYS);
//                                     }}
//                                     edited={isEdited("hikeAmount")}
//                                     invalid={!!hikeErr}
//                                     locked={!hikeEditable}
//                                   />
//                                   <span style={lab}>Hike Amount</span>
//                                 </div>
//                               )}
//                               {!hid("hikePct") && (
//                                 <div className="flex w-[30%] min-w-[64px] flex-col gap-0.5">
//                                   <EditInput
//                                     value={
//                                       draft.pctStr ??
//                                       (exceptionBase !== null && baseNow
//                                         ? (
//                                             ((Number(employee.hikeAmount) ||
//                                               0) /
//                                               baseNow) *
//                                             100
//                                           ).toFixed(2)
//                                         : (
//                                             Number(employee.hikePct) || 0
//                                           ).toFixed(2))
//                                     }
//                                     onLive={liveHikePct}
//                                     onCommit={(v) => {
//                                       handleHikePctChange(v);
//                                       clearDraft(HIKE_DRAFT_KEYS);
//                                     }}
//                                     edited={isEdited("hikeAmount")}
//                                     invalid={!!hikeErr}
//                                     locked={!hikeEditable}
//                                   />
//                                   <span style={lab}>Hike%</span>
//                                 </div>
//                               )}
//                             </div>
//                             {hikeErr && (
//                               <span
//                                 role="alert"
//                                 style={{
//                                   ...subNote,
//                                   color: RED,
//                                   fontWeight: 700,
//                                 }}
//                               >
//                                 {hikeErr}
//                               </span>
//                             )}
//                           </FieldRow>
//                         )}

//                         {/* Joining Bonus */}
//                         <FieldRow
//                           label="Joining Bonus"
//                           exc={excEach((rec) => (
//                             <ReadOnlyInput value={excVal(rec.joiningBonus)} />
//                           ))}
//                           prev={
//                             <ReadOnlyInput
//                               value={dashPrev(last?.joiningBonus)}
//                             />
//                           }
//                         >
//                           {naBox}
//                         </FieldRow>

//                         {/* Performance Bonus / Instalment */}
//                         {!hid("allocatedPBAmount") && (
//                           <FieldRow
//                             label="Performance Bonus (PB) / Instalment"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput
//                                 value={excVal(rec.performanceBonus)}
//                               />
//                             ))}
//                             prev={
//                               <div
//                                 style={{
//                                   display: "grid",
//                                   gridTemplateColumns: "minmax(0,1fr) 70px",
//                                   gap: 6,
//                                 }}
//                               >
//                                 <ReadOnlyInput
//                                   value={dashPrev(last?.performanceBonus)}
//                                 />
//                                 <ReadOnlyInput
//                                   value={payFloors.pbMonth || "—"}
//                                 />
//                               </div>
//                             }
//                             diff={
//                               <DiffValue
//                                 value={vsLast(
//                                   livePB,
//                                   last?.performanceBonus || 0,
//                                 )}
//                                 caption="vs last year"
//                               />
//                             }
//                           >
//                             <div className="flex items-center gap-1.5">
//                               <EditInput
//                                 key={`${employee.id}-allocatedPBAmount-${payReset.pb}`}
//                                 className="flex-1"
//                                 defaultValue={fmt(proposedPB ?? 0)}
//                                 edited={isEdited("allocatedPBAmount")}
//                                 locked={!canEditF("allocatedPBAmount")}
//                                 invalid={pbLow}
//                                 onLive={(v) => {
//                                   setDraft({ pbStr: v });
//                                   if (payErr.pb)
//                                     setPayErr((e) => ({ ...e, pb: "" }));
//                                 }}
//                                 onCommit={(v) => {
//                                   // Same as the Appraisal Sheet: a value below
//                                   // "PB to be Paid" is flagged (red) but kept.
//                                   const n = parseAmount(v);
//                                   setPayErr((e) => ({ ...e, pb: "" }));
//                                   if (
//                                     !((Number(n) || 0) > 0) &&
//                                     !isBlank(employee.pbInstallment) &&
//                                     canEditF("pbInstallment")
//                                   ) {
//                                     // PB 0 / cleared: Instalment resets to empty.
//                                     commitLinked({
//                                       allocatedPBAmount: n,
//                                       pbInstallment: "",
//                                     });
//                                   } else {
//                                     commit("allocatedPBAmount", n);
//                                   }
//                                   clearDraft(["pbStr"]);
//                                 }}
//                               />
//                               {exceptionalMode ? (
//                                 <select
//                                   value={employee.monthPB || ""}
//                                   disabled={!canEditF("allocatedPBAmount")}
//                                   onChange={(e) => saveExceptionalMonth("PB", e.target.value, livePB)}
//                                   className="h-[30px] w-[76px] shrink-0 rounded border px-1 text-[11px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
//                                 >
//                                   <option value="">Month</option>
//                                   {["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"].map((month) => <option key={month} value={month}>{month}</option>)}
//                                 </select>
//                               ) : !hid("pbInstallment") && (
//                                 <select
//                                   key={`${employee.id}-pbInstallment`}
//                                   title={
//                                     canEditF("pbInstallment")
//                                       ? undefined
//                                       : LOCKED_TITLE
//                                   }
//                                   disabled={
//                                     !canEditF("pbInstallment") ||
//                                     !(
//                                       (Number(employee.allocatedPBAmount) ||
//                                         0) > 0
//                                     )
//                                   }
//                                   value={
//                                     !(
//                                       (Number(employee.allocatedPBAmount) ||
//                                         0) > 0
//                                     )
//                                       ? ""
//                                       : isBlank(employee.pbInstallment)
//                                         ? defaultInstallment(employee)
//                                         : String(employee.pbInstallment)
//                                   }
//                                   onChange={(e) =>
//                                     commit("pbInstallment", e.target.value)
//                                   }
//                                   className="h-[30px] w-[64px] shrink-0 rounded border px-1 text-[12px] outline-none focus:border-[#0B7A75] disabled:cursor-not-allowed disabled:opacity-60"
//                                   style={
//                                     canEditF("pbInstallment")
//                                       ? fieldStyle(isEdited("pbInstallment"))
//                                       : lockedStyle
//                                   }
//                                 >
//                                   <option value="">—</option>
//                                   {INSTALLMENT_OPTIONS.map((o) => (
//                                     <option key={o}>{o}</option>
//                                   ))}
//                                 </select>
//                               )}
//                             </div>
//                             {exceptionalMode && (
//                               <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
//                                 <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
//                                   <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">PB Paid So Far</div>
//                                   <div className="text-xs font-semibold tabular-nums text-slate-800">{fmt(exceptionalPBSummary?.paid || 0)}</div>
//                                 </div>
//                                 <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
//                                   <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">PB Instalments</div>
//                                   <ScheduleList records={[...(exceptionalPBSummary?.committedRecords || []), ...(exceptionalPBSummary?.annualRecords || [])]} empty="No prior PB instalments" />
//                                 </div>
//                                 {!!exceptionalPBSummary?.requestRecords?.length && (
//                                   <div className="rounded border border-slate-200 bg-white px-2 py-1.5 sm:col-span-2">
//                                     <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">New PB Schedule</div>
//                                     <ScheduleList records={exceptionalPBSummary.requestRecords} empty="No new PB instalments" />
//                                   </div>
//                                 )}
//                               </div>
//                             )}
//                             <span
//                               role={payErr.pb || pbLow ? "alert" : undefined}
//                               style={{
//                                 ...subNote,
//                                 color: payErr.pb || pbLow ? RED : MUTED,
//                                 fontWeight: payErr.pb || pbLow ? 700 : 400,
//                               }}
//                             >
//                               {payErr.pb || (pbLow ? pbLowMsg : pbNote)}
//                             </span>
//                           </FieldRow>
//                         )}

//                         {/* Retention Bonus */}
//                         {!hid("newRB") && (
//                           <FieldRow
//                             label="Retention Bonus (RB)"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput
//                                 value={excVal(rec.retentionBonus)}
//                               />
//                             ))}
//                             prev={
//                               <ReadOnlyInput
//                                 value={dashPrev(last?.retentionBonus)}
//                               />
//                             }
//                             diff={
//                               <DiffValue
//                                 value={vsLast(
//                                   liveRB,
//                                   last?.retentionBonus || 0,
//                                 )}
//                                 caption="vs last year"
//                               />
//                             }
//                           >
//                             {exceptionalMode ? (
//                               <div className="flex flex-wrap items-center gap-1.5">
//                                 <EditInput
//                                   key={`${employee.id}-newRB-${payReset.rb}`}
//                                   defaultValue={fmt(proposedRB ?? 0)}
//                                   edited={isEdited("newRB")}
//                                   locked={!canEditF("newRB")}
//                                   invalid={rbLow}
//                                   className="min-w-0 flex-1"
//                                   onLive={(v) => {
//                                     setDraft({ rbStr: v });
//                                     if (payErr.rb) setPayErr((e) => ({ ...e, rb: "" }));
//                                   }}
//                                   onCommit={(v) => {
//                                     const n = Number(String(v).replace(/[^0-9.]/g, "")) || 0;
//                                     setPayErr((e) => ({ ...e, rb: "" }));
//                                     commit("newRB", n);
//                                     clearDraft(["rbStr"]);
//                                   }}
//                                 />
//                                 <select
//                                   value={employee.monthRB || ""}
//                                   disabled={!canEditF("newRB")}
//                                   onChange={(e) => saveExceptionalMonth("RB", e.target.value, liveRB)}
//                                   aria-label="RB payment month"
//                                   className="h-[30px] w-[76px] shrink-0 rounded border px-1 text-[11px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
//                                 >
//                                   <option value="">Month</option>
//                                   {["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"].map((month) => <option key={month} value={month}>{month}</option>)}
//                                 </select>
//                                 <select
//                                   value={Number(employee.retentionPeriodMonths) || 0}
//                                   disabled={!canEditF("newRB")}
//                                   onChange={(e) => saveExceptionalRepay(Number(e.target.value))}
//                                   aria-label="RB repayment period"
//                                   title="Repay if leaves"
//                                   className="h-[30px] w-[122px] shrink-0 rounded border px-1 text-[10px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
//                                 >
//                                   {[0, 6, 12, 18, 24].map((months) => (
//                                     <option key={months} value={months}>{months ? "Within " + months + " months" : "No repayment"}</option>
//                                   ))}
//                                 </select>
//                               </div>
//                             ) : (
//                               <EditInput
//                                 key={`${employee.id}-newRB-${payReset.rb}`}
//                                 defaultValue={fmt(proposedRB ?? 0)}
//                                 edited={isEdited("newRB")}
//                                 locked={!canEditF("newRB")}
//                                 invalid={rbLow}
//                                 className="w-[75%]"
//                                 onLive={(v) => {
//                                   setDraft({ rbStr: v });
//                                   if (payErr.rb) setPayErr((e) => ({ ...e, rb: "" }));
//                                 }}
//                                 onCommit={(v) => {
//                                   const n = Number(String(v).replace(/[^0-9.]/g, "")) || 0;
//                                   setPayErr((e) => ({ ...e, rb: "" }));
//                                   commit("newRB", n);
//                                   clearDraft(["rbStr"]);
//                                 }}
//                               />
//                             )}
//                             {exceptionalMode && (
//                               <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
//                                 <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
//                                   <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">RB Paid So Far</div>
//                                   <div className="text-xs font-semibold tabular-nums text-slate-800">{fmt(exceptionalRBSummary?.paid || 0)}</div>
//                                 </div>
//                                 <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
//                                   <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">RB Instalments</div>
//                                   <ScheduleList records={[...(exceptionalRBSummary?.committedRecords || []), ...(exceptionalRBSummary?.annualRecords || [])]} empty="No prior RB instalments" />
//                                 </div>
//                                 {!!exceptionalRBSummary?.requestRecords?.length && (
//                                   <div className="rounded border border-slate-200 bg-white px-2 py-1.5 sm:col-span-2">
//                                     <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">New RB Schedule</div>
//                                     <ScheduleList records={exceptionalRBSummary.requestRecords} empty="No new RB instalments" />
//                                   </div>
//                                 )}
//                               </div>
//                             )}
//                             <span
//                               role={payErr.rb || rbLow ? "alert" : undefined}
//                               style={{
//                                 ...subNote,
//                                 color: payErr.rb || rbLow ? RED : MUTED,
//                                 fontWeight: payErr.rb || rbLow ? 700 : 400,
//                               }}
//                             >
//                               {payErr.rb || (rbLow ? rbLowMsg : rbNote)}
//                             </span>
//                           </FieldRow>
//                         )}

//                         {/* Total CTC with Rewards */}
//                         {!hid("totalCTCWithRewards") && (
//                           <FieldRow
//                             label="Total CTC with Rewards"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput
//                                 value={rec.newCTC ? inr(rec.newCTC) : "—"}
//                               />
//                             ))}
//                             prev={
//                               <ReadOnlyInput
//                                 value={
//                                   ctcCompare.currentCtc
//                                     ? inr(ctcCompare.currentCtc)
//                                     : "0"
//                                 }
//                               />
//                             }
//                             diff={
//                               ctcCompare.lastCtc ? (
//                                 <DiffValue
//                                   value={liveCtc - ctcCompare.lastCtc}
//                                   caption={`${Math.abs(ctcCompare.pct).toFixed(1)}%`}
//                                 />
//                               ) : null
//                             }
//                           >
//                             <ReadOnlyInput value={inr(liveCtc)} bold />
//                           </FieldRow>
//                         )}

//                         {/* Target PB for Next Year */}
//                         {!hid("targetPBNextYear") && (
//                           <FieldRow
//                             label="Target PB for Next Year"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput value={excVal(rec.targetPB)} />
//                             ))}
//                             prev={<ReadOnlyInput value={fmt(prevTPB)} />}
//                             diff={
//                               <DiffValue
//                                 value={
//                                   (liveHist?.tpb ??
//                                     Number(employee.targetPBNextYear) ??
//                                     0) - prevTPB
//                                 }
//                                 caption="vs last year"
//                               />
//                             }
//                           >
//                             <EditInput
//                               key={`${employee.id}-targetPBNextYear`}
//                               defaultValue={fmt(employee.targetPBNextYear ?? 0)}
//                               edited={isEdited("targetPBNextYear")}
//                               locked={!canEditF("targetPBNextYear")}
//                               onLive={(v) => setDraft({ tpbStr: v })}
//                               onCommit={(v) => {
//                                 commit("targetPBNextYear", parseAmount(v));
//                                 clearDraft(["tpbStr"]);
//                               }}
//                             />
//                           </FieldRow>
//                         )}

//                         {/* Target PB Criteria */}
//                         {!hid("targetPBCriteria") && (
//                           <FieldRow
//                             label="Target PB Criteria"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput value={dash(rec.criteria)} />
//                             ))}
//                             prev={
//                               <ReadOnlyInput
//                                 value={dash(
//                                   employee.currentTargetPBCriteria ??
//                                     employee.targetPBCriteria,
//                                 )}
//                               />
//                             }
//                           >
//                             <textarea
//                               key={`${employee.id}-targetPBCriteria`}
//                               defaultValue={blankStr(employee.targetPBCriteria)}
//                               onBlur={(e) =>
//                                 commit("targetPBCriteria", e.target.value)
//                               }
//                               rows={2}
//                               disabled={!canEditF("targetPBCriteria")}
//                               title={
//                                 canEditF("targetPBCriteria")
//                                   ? undefined
//                                   : LOCKED_TITLE
//                               }
//                               className="h-[30px] w-full min-w-0 resize-none rounded border px-2.5 py-1 text-[12.5px] outline-none focus:border-[#0B7A75]"
//                               style={
//                                 canEditF("targetPBCriteria")
//                                   ? fieldStyle(isEdited("targetPBCriteria"))
//                                   : lockedStyle
//                               }
//                             />
//                           </FieldRow>
//                         )}

//                         {/* Designation / New Title */}
//                         {!(hid("designation") && hid("newTitle")) && (
//                           <FieldRow
//                             label="Designation / New Title"
//                             hidePrev={hid("designation")}
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput
//                                 value={dash(
//                                   rec.designation === "—"
//                                     ? ""
//                                     : rec.designation,
//                                 )}
//                               />
//                             ))}
//                             prev={
//                               <ReadOnlyInput
//                                 value={dash(employee.designation)}
//                               />
//                             }
//                             diff={
//                               <span style={{ ...subNote, fontWeight: 600 }}>
//                                 {hid("eligibleForPromotion")
//                                   ? null
//                                   : `Eligible: ${dash(employee.eligibleForPromotion)}`}
//                               </span>
//                             }
//                           >
//                             {!hid("newTitle") && (
//                               <select
//                                 key={`${employee.id}-newTitle`}
//                                 value={
//                                   employee.newTitle ||
//                                   employee.designation ||
//                                   ""
//                                 }
//                                 onChange={(e) =>
//                                   handleNewTitleChange(e.target.value)
//                                 }
//                                 disabled={!titleEditable}
//                                 title={titleEditable ? undefined : LOCKED_TITLE}
//                                 className="h-[30px] w-full min-w-0 rounded border px-1.5 text-[12.5px] outline-none focus:border-[#0B7A75]"
//                                 style={
//                                   titleEditable
//                                     ? fieldStyle(isEdited("newTitle"))
//                                     : lockedStyle
//                                 }
//                               >
//                                 {titleOptions.map((t) => {
//                                   const v =
//                                     typeof t === "string"
//                                       ? t
//                                       : (t?.value ?? t?.label);
//                                   const l =
//                                     typeof t === "string"
//                                       ? t
//                                       : (t?.label ?? t?.value);
//                                   return (
//                                     <option key={v} value={v}>
//                                       {l}
//                                     </option>
//                                   );
//                                 })}
//                               </select>
//                             )}
//                           </FieldRow>
//                         )}

//                         {/* Comp Manager Remarks */}
//                         {!hid("compManagerRemarks") && (
//                           <FieldRow
//                             label="Comp Manager Remarks"
//                             exc={excEach((rec) => (
//                               <ReadOnlyInput value={dash(rec.remarks)} />
//                             ))}
//                             prev={
//                               <ReadOnlyInput
//                                 value={dash(
//                                   baselineRef.current[employee.id]
//                                     ?.compManagerRemarks,
//                                 )}
//                               />
//                             }
//                           >
//                             <textarea
//                               key={`${employee.id}-compManagerRemarks`}
//                               defaultValue={blankStr(
//                                 employee.compManagerRemarks,
//                               )}
//                               onBlur={(e) =>
//                                 commit("compManagerRemarks", e.target.value)
//                               }
//                               rows={2}
//                               placeholder="Add remarks for this cycle"
//                               disabled={!canEditF("compManagerRemarks")}
//                               title={
//                                 canEditF("compManagerRemarks")
//                                   ? undefined
//                                   : LOCKED_TITLE
//                               }
//                               className="w-full min-w-0 resize-none rounded border px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#0B7A75]"
//                               style={
//                                 canEditF("compManagerRemarks")
//                                   ? fieldStyle(isEdited("compManagerRemarks"))
//                                   : lockedStyle
//                               }
//                             />
//                           </FieldRow>
//                         )}
//                       </div>
//                     );
//                   })()}
//                 </div>
//               </div>

//               {/* Counter + Previous / Save & next: normal flow, always visible */}
//               <div
//                 className="ds-foot"
//                 style={{ borderTop: `1px solid ${LINE}` }}
//               >
//                 <div className="flex w-full items-center justify-between gap-3">
//                   <span className="text-[13px]" style={{ color: MUTED }}>
//                     <b style={{ color: INK }}>{safeIndex + 1}</b> of{" "}
//                     {rows.length} · {scopeLabel}
//                   </span>
//                   <div className="flex items-center gap-2">
//                     {exceptionalMode && onExceptionalSendForApproval &&
//                       ["approved", "sent back"].includes(currentExceptionalRequestStatus.toLowerCase()) && (
//                         <button
//                           type="button"
//                           onMouseDown={(event) => event.preventDefault()}
//                           onClick={() => onExceptionalSendForApproval(employee)}
//                           disabled={exceptionalSaving || exceptionalSending || exceptionalWithdrawing || readOnlyCycle || !detailEditable}
//                           className="rounded px-3 py-[5px] text-[12px] font-bold disabled:opacity-50"
//                           style={{ background: "#0B7A75", color: "#fff" }}
//                         >
//                           {exceptionalSending ? "Sending…" : currentExceptionalRequestStatus.toLowerCase() === "sent back" ? "Resend for approval" : "Send for approval"}
//                         </button>
//                       )}
//                     {exceptionalMode && onExceptionalWithdraw &&
//                       ["in approval", "sent back"].includes(currentExceptionalRequestStatus.toLowerCase()) && (
//                         <button
//                           type="button"
//                           onMouseDown={(event) => event.preventDefault()}
//                           onClick={() => onExceptionalWithdraw(employee)}
//                           disabled={exceptionalSaving || exceptionalSending || exceptionalWithdrawing || readOnlyCycle || !detailEditable}
//                           className="rounded border px-3 py-[5px] text-[12px] font-semibold disabled:opacity-50"
//                           style={{ borderColor: "#B42318", color: "#B42318", background: "#fff" }}
//                         >
//                           {exceptionalWithdrawing ? "Withdrawing…" : "Withdraw"}
//                         </button>
//                       )}
//                     <button
//                       type="button"
//                       onMouseDown={(event) => event.preventDefault()}
//                       onClick={() => goTo(safeIndex - 1)}
//                       disabled={safeIndex <= 0}
//                       className="rounded border px-3 py-[5px] text-[12.5px] font-semibold"
//                       style={{
//                         borderColor: LINE,
//                         background: "#fff",
//                         color: safeIndex <= 0 ? "#9AA7B4" : INK,
//                       }}
//                     >
//                       ‹ Previous
//                     </button>
//                     <button
//                       type="button"
//                       onMouseDown={(event) => event.preventDefault()}
//                       onClick={() => goTo(safeIndex + 1)}
//                       className="rounded px-3.5 py-[5px] text-[12.5px] font-bold"
//                       style={{ background: NAVY, color: "#fff" }}
//                     >
//                       Save &amp; next ›
//                     </button>
//                   </div>
//                 </div>
//               </div>
//             </section>

//             {/* EMPLOYEE INFO panel (was "Feedback") */}
//             {cardOpen && (
//               <aside className="ds-side" aria-label="Employee Info">
//                 <DetailSidePanel
//                   employee={panelEmployee}
//                   rows={rows}
//                   priorCycles={normalPrior}
//                   feedbackItems={feedbackData.items}
//                   currentCycleName={currentCycleName}
//                   live={panelLive}
//                   budget={panelBudget}
//                   audit={cachedAudit}
//                   budgetCtx={budgetContext}
//                   onViewBudget={handleViewBudget}
//                   width={panelWidth}
//                   maxWidth={panelMax}
//                   onWidthChange={setFeedbackWidth}
//                   onClose={closePanel}
//                 />
//               </aside>
//             )}

//             {/* Closed panels: dark tabs on the right edge, like Bulk Edit */}
//             {!cardOpen && (
//               <aside className="ds-rail" aria-label="Side panels">
//                 <button
//                   type="button"
//                   className="ds-tab"
//                   onClick={() => setCardOpen(true)}
//                   aria-label="Open Employee Info"
//                 >
//                   Employee Info ‹
//                 </button>
//               </aside>
//             )}
//           </div>
//         )}
//       </div>

//       {/* ============ SCREEN 2 - scroll the page to reach history ============ */}
//       {employee && renderBeforeHistory ? renderBeforeHistory(employee) : null}

//       {employee ? (
//         <section className="ds-card ds-hist" aria-label="Employee history">
//           <div
//             className="shrink-0 px-4 py-2 text-[14px] font-extrabold"
//             style={{ background: NAVY, color: "#fff" }}
//           >
//             Employee History — {hid("name") ? employee.empId : employee.name} ·{" "}
//             {cycleCountText([{}, ...priorCycles])}
//           </div>

//           <div className="ds-scroll">
//             <div ref={histGridRef}>
//               <div
//                 className="grid text-[11.5px] font-bold"
//                 style={{
//                   gridTemplateColumns: histGrid(histWidths),
//                   background: SOFT,
//                   color: INK,
//                   borderBottom: `1px solid ${LINE}`,
//                 }}
//               >
//                 {[
//                   { key: "cycle", label: "Appraisal Cycle Name", formula: "" },
//                   ...(histShowDesignation
//                     ? [
//                         {
//                           key: "designation",
//                           label: "Designation",
//                           formula: "",
//                         },
//                       ]
//                     : []),
//                   ...histShown.map(({ col }) => col),
//                 ].map((c, i, all) => (
//                   <div
//                     key={c.key}
//                     style={{
//                       position: "relative",
//                       display: "flex",
//                       flexDirection: "column",
//                       alignItems: "center",
//                       justifyContent: "flex-start",
//                       textAlign: "center",
//                       padding: "6px 6px",
//                       lineHeight: 1.2,
//                       overflowWrap: "anywhere",
//                       borderRight: `1px solid ${LINE}`,
//                       minWidth: 0,
//                     }}
//                   >
//                     <div>{c.label}</div>
//                     {c.note ? (
//                       <div style={{ fontSize: 10, fontWeight: 400 }}>
//                         {c.note}
//                       </div>
//                     ) : null}
//                     <div
//                       style={{
//                         minHeight: 14,
//                         color: "#1d4ed8",
//                         fontWeight: 700,
//                         fontSize: 11,
//                       }}
//                     >
//                       {c.formula}
//                     </div>
//                     {i < all.length - 1 ? (
//                       <span
//                         role="separator"
//                         aria-orientation="vertical"
//                         title="Drag to resize · double-click to reset"
//                         onMouseDown={(e) =>
//                           startHistResize(i, e, histGridRef.current)
//                         }
//                         onDoubleClick={resetHistWidths}
//                         style={{
//                           position: "absolute",
//                           right: -3,
//                           top: 0,
//                           height: "100%",
//                           width: 6,
//                           cursor: "col-resize",
//                           zIndex: 2,
//                         }}
//                       />
//                     ) : null}
//                   </div>
//                 ))}
//               </div>

//               {/* current cycle row */}
//               {liveHist
//                 ? (() => {
//                     const last = normalPrior[0]
//                       ? priorVals(normalPrior[0])
//                       : null;
//                     const cur = [
//                       baseNow,
//                       0,
//                       liveHist.pbTotal,
//                       liveHist.rb,
//                       liveHist.bonus,
//                       liveHist.hike,
//                       liveCtc,
//                       liveHist.tpb,
//                       liveBase,
//                     ];
//                     return (
//                       <div
//                         className="grid items-stretch text-[12px]"
//                         style={{
//                           gridTemplateColumns: histGrid(histWidths),
//                           background: "#FFF8D6",
//                           borderBottom: `1px solid ${LINE}`,
//                         }}
//                       >
//                         <div
//                           style={histTextCell({
//                             padding: "4px 10px",
//                             color: LTEAL,
//                             fontWeight: 800,
//                           })}
//                         >
//                           {currentCycleName} ★
//                         </div>
//                         {histShowDesignation && (
//                           <div
//                             style={histTextCell({
//                               textAlign: "center",
//                               color: INK,
//                             })}
//                           >
//                             {feedbackDesignation(
//                               feedbackData.items,
//                               currentCycleName,
//                             ) ||
//                               (String(employee.eligibleForPromotion || "").toLowerCase() === "yes" &&
//                               employee.newTitle
//                                 ? employee.newTitle
//                                 : employee.designation) ||
//                               "—"}
//                           </div>
//                         )}
//                         {histShown.map(({ slot: i }) => (
//                           <HistCell
//                             key={i}
//                             value={cur[i]}
//                             prev={last ? last[i] : null}
//                           />
//                         ))}
//                       </div>
//                     );
//                   })()
//                 : null}

//               {/* prior cycles */}
//               {priorCycles.map((h, i) => {
//                 const vals = priorVals(h);
//                 const exc = isExceptionRecord(h);
//                 // The next normal cycle continues from the previous NORMAL cycle (skips exceptions).
//                 // An exception is compared with the cycle right before it, so it
//                 // shows its own change line like every other row.
//                 const olderRec = exc
//                   ? priorCycles[i + 1] || null
//                   : olderNormal(priorCycles, i);
//                 const older = olderRec ? priorVals(olderRec) : null;
//                 return (
//                   <div
//                     key={`${normalizeYearKey(h.cycleName || h.year)}-${i}`}
//                     className="grid items-stretch text-[12px]"
//                     style={{
//                       gridTemplateColumns: histGrid(histWidths),
//                       background: exc ? EXCEPTION_ROW_BG : "#fff",
//                       fontStyle: exc ? "italic" : undefined,
//                       borderBottom: `1px solid ${LINE}`,
//                     }}
//                   >
//                     <div
//                       style={histTextCell({
//                         padding: "4px 10px",
//                         fontWeight: exc ? 600 : 700,
//                         color: exc ? EXCEPTION_NAME : INK,
//                       })}
//                     >
//                       {h.cycleName || h.year}
//                     </div>
//                     {histShowDesignation && (
//                       <div
//                         style={histTextCell({
//                           textAlign: "center",
//                           color: exc ? EXCEPTION_TEXT : INK,
//                         })}
//                       >
//                         {feedbackDesignation(
//                           feedbackData.items,
//                           h.cycleName,
//                           h.year,
//                         ) ||
//                           (h.designation && h.designation !== "—"
//                             ? h.designation
//                             : h.title && h.title !== "—"
//                               ? h.title
//                               : "") ||
//                           "—"}
//                       </div>
//                     )}
//                     {histShown.map(({ slot: c }) => (
//                       <HistCell
//                         key={c}
//                         value={vals[c]}
//                         prev={older ? older[c] : null}
//                         exc={exc}
//                       />
//                     ))}
//                   </div>
//                 );
//               })}
//             </div>

//             {historyState?.loading ? (
//               <div className="px-4 py-3 text-[12px]" style={{ color: MUTED }}>
//                 Loading history…
//               </div>
//             ) : null}
//             {historyState?.error ? (
//               <div className="px-4 py-3 text-[12px]" style={{ color: RED }}>
//                 {historyState.error}
//               </div>
//             ) : null}
//             {!historyState?.loading &&
//             !historyState?.error &&
//             priorCycles.length === 0 ? (
//               <div className="px-4 py-3 text-[12px]" style={{ color: MUTED }}>
//                 No earlier cycles on record.
//               </div>
//             ) : null}
//           </div>

//           <div
//             className="flex shrink-0 flex-wrap items-center gap-4 border-t px-4 py-2 text-[11.5px]"
//             style={{ borderColor: LINE, color: MUTED }}
//           >
//             <span className="inline-flex items-center gap-1.5">
//               <i
//                 className="inline-block h-[12px] w-[12px] rounded-[3px] border"
//                 style={{ background: "#FFF8D6", borderColor: "#E8D98A" }}
//               />
//               This cycle (not yet final)
//             </span>
//             <span className="inline-flex items-center gap-1.5">
//               <i
//                 className="inline-block h-[12px] w-[12px] rounded-[3px]"
//                 style={{ background: GREEN }}
//               />
//               Increase vs previous cycle
//             </span>
//             <span className="inline-flex items-center gap-1.5">
//               <i
//                 className="inline-block h-[12px] w-[12px] rounded-[3px]"
//                 style={{ background: RED }}
//               />
//               Decrease
//             </span>
//             {priorCycles.some(isExceptionRecord) ? (
//               <span className="inline-flex items-center gap-1.5">
//                 <i
//                   className="inline-block h-[12px] w-[12px] rounded-[3px] border"
//                   style={{
//                     background: EXCEPTION_ROW_BG,
//                     borderColor: "#D4DBE5",
//                   }}
//                 />
//                 Exception (between cycles)
//               </span>
//             ) : null}
//           </div>
//         </section>
//       ) : null}
//     </div>
//   );
// }

// export default DetailScreenPage;
import {
  money as formatMoney,
  plainNumberText,
  moneyLakhs,
} from "@/lib/currency-format";
import {
  EXCEPTION_NAME,
  EXCEPTION_ROW_BG,
  EXCEPTION_TEXT,
  cycleCountText,
  isExceptionRecord,
} from "@/lib/history-exceptions";
import {
  hikeAmountFromPct,
  hikePctFromAmount,
  roundPct,
} from "@/lib/hike-math";
import {
  Fragment,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getSelectedEmpId, setSelectedEmpId } from "@/lib/selected-employee";
import { useAppraisal } from "@/lib/appraisal-store";
import { useAccess } from "@/lib/access-store";
import {
  NEW_TITLES,
  INSTALLMENT_OPTIONS,
  defaultInstallment,
  inr,
  totalOfPB,
  totalBonus as calcTotalBonus,
  newBaseSalary,
  totalCTCWithRewards,
} from "@/lib/appraisal-data";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";
import { useBudget } from "@/lib/budget-store";
import { useDistributionBudget } from "@/lib/distribution-budget";
import { getExceptionalBonusSummary, ScheduleList } from "@/components/exceptional/ExceptionalBonusView";
import {
  BudgetStatsBar,
  resolveBudgetAllocated,
  sumBudgetConsumed,
  sumTargetPB,
} from "./BudgetStatsBar";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useViewAs, currentUserMatchesManager } from "@/lib/view-as-store";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { useNotices, withPreviewBudgetNotice } from "@/lib/notices";
import { cycleKey, useEmployeeFeedback } from "@/lib/employee-feedback";
import { ExceptionalBonusCurrent, ExceptionalBonusProposed, ExceptionalBonusDiff } from "@/components/exceptional/ExceptionalBonusCells";
import { useColumnResize } from "@/lib/use-column-resize";
import { useSelectedLocation } from "@/lib/location-store";
import { useIsTechEdLogin, useRemoteDetailNotes } from "@/lib/my-notes-api";
import { DetailSidePanel, PANEL_MIN_W } from "./DetailSidePanel";
import { cycleNameWithoutLocation } from "@/lib/cycle-name";

const APPRAISAL_HISTORY_API_URL = catalystFunctionUrl("appraisalhistoryapi");
const NAVY = "#12304f";
const TEAL = "#14a3a3";
/* Ledger look: Inter. Load it once in index.html:
   <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"> */
const FONT = '"Inter", "Segoe UI", system-ui, Arial, sans-serif';
/* Ledger tokens */
const INK = "#102A43";
const LTEAL = "#0B7A75";
const LINE = "#E3E9EC";
const SOFT = "#EEF3F3";
const MUTED = "#5F7482";
const GREEN = "#12805C";
const RED = "#B42318";
const CURRENT_CYCLE = "Apr-26";
const DETAIL_EMPLOYEE_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

/* ------------------------------------------------------------------
   FRONTEND-ONLY SETTINGS (layout / banner). None of these touch data.
   ------------------------------------------------------------------ */
const BUDGET_PATH = "/budget-distribution";

const NOTES_KEY = "appraisal.myNotes";
const NOTE_DRAFT_KEY = "appraisal.noteDraft";

const readStore = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const writeStore = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable — ignore
  }
};

const formatNoteTime = () => {
  const d = new Date();
  return (
    d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }) +
    " " +
    `0${d.getHours()}`.slice(-2) +
    ":" +
    `0${d.getMinutes()}`.slice(-2)
  );
};

function NotesPopover({ contextLabel, floating = false, onClose }) {
  // A Tech-Ed login keeps these notes in the account (LastEdit_MyNotes table),
  // per location. Every other login keeps them in this browser, as before.
  const techEd = useIsTechEdLogin();
  const [location] = useSelectedLocation();
  const remote = useRemoteDetailNotes(techEd, location);
  const [localNotes, setNotes] = useState(() => readStore(NOTES_KEY, []));
  const notes = remote ? remote.notes : localNotes;
  const [saveProblem, setSaveProblem] = useState("");
  const [text, setText] = useState(() => readStore(NOTE_DRAFT_KEY, ""));
  const [tie, setTie] = useState(true);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const canSave = text.trim().length > 0 && !saving;

  useEffect(() => {
    if (!justSaved) return undefined;
    const timer = setTimeout(() => setJustSaved(false), 1800);
    return () => clearTimeout(timer);
  }, [justSaved]);

  const onTextChange = (value) => {
    setText(value);
    setJustSaved(false);
    writeStore(NOTE_DRAFT_KEY, value);
  };

  const saveNote = async () => {
    const trimmed = text.trim();
    if (!trimmed || saving) return;

    if (remote) {
      setSaveProblem("");
      setSaving(true);
      try {
        await remote.add({ text: trimmed, ctx: tie ? contextLabel : "" });
        setText("");
        writeStore(NOTE_DRAFT_KEY, "");
        setJustSaved(true);
      } catch (error) {
        // The draft stays in the box so nothing is lost.
        setSaveProblem(error?.message || "The note could not be saved.");
      } finally {
        setSaving(false);
      }
      return;
    }

    const next = [
      ...notes,
      {
        id: String(Date.now()),
        at: formatNoteTime(),
        text: trimmed,
        ctx: tie ? contextLabel : "",
      },
    ];

    setNotes(next);
    writeStore(NOTES_KEY, next);
    setText("");
    writeStore(NOTE_DRAFT_KEY, "");
    setJustSaved(true);
  };

  const clearDraft = () => {
    setText("");
    writeStore(NOTE_DRAFT_KEY, "");
  };

  const deleteNote = async (id) => {
    if (remote) {
      setSaveProblem("");
      try {
        await remote.remove(id);
      } catch (error) {
        setSaveProblem(error?.message || "The note could not be deleted.");
      }
      return;
    }
    const next = notes.filter((note) => note.id !== id);
    setNotes(next);
    writeStore(NOTES_KEY, next);
  };

  return (
    <div
      className={`${floating ? "" : "absolute right-0 top-full mt-1.5"} z-[300] w-[380px] max-w-[calc(100vw-1rem)] rounded-xl border bg-white px-3.5 py-3 text-[12.5px] text-[#111827] shadow-[0_8px_24px_rgba(17,24,39,.14)]`}
      style={{ fontFamily: FONT }}
    >
      <h4
        className="mb-1.5 flex items-center justify-between text-[13px] font-extrabold"
        style={{ color: NAVY }}
      >
        My notes
        <span className="ml-auto flex items-center gap-2">
          {remote && (
            <span className="text-[11px] font-semibold" style={{ color: MUTED }}>
              {remote.status === "loading"
                ? "Loading your notes…"
                : remote.status === "failed"
                  ? "Could not reach your account"
                  : "Saved to your account · only you see them"}
            </span>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close My notes"
              title="Close"
              className="inline-flex size-6 items-center justify-center rounded-md text-[#64748b] transition-colors hover:bg-[#eef2f7] hover:text-[#102a43] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2f6fed]"
            >
              <X className="size-4" strokeWidth={2.25} />
            </button>
          )}
        </span>
      </h4>

      <textarea
        value={text}
        onChange={(event) => onTextChange(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            saveNote();
          }
        }}
        placeholder="Write a note…"
        className="min-h-[90px] w-full resize-y rounded-md border p-2 text-[12.5px] outline-none focus:border-[#102a43]"
        style={{ borderColor: "#d1d5db" }}
      />

      <label
        className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold"
        style={{ color: "#374151" }}
      >
        <input
          type="checkbox"
          checked={tie}
          onChange={(event) => setTie(event.target.checked)}
          className="accent-[#102a43]"
        />
        Mention the employee on screen
      </label>

      <div className="mt-2 flex items-center justify-end gap-2">
        <span
          aria-live="polite"
          className="mr-auto text-[11px] font-semibold"
          style={{ color: justSaved ? "#166534" : MUTED }}
        >
          {saving
            ? "Saving…"
            : justSaved
              ? "✓ Note saved"
              : text.trim()
                ? "Draft kept · Ctrl+Enter to save"
                : ""}
        </span>

        <button
          type="button"
          onClick={clearDraft}
          disabled={!text.trim() || saving}
          className="h-8 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 text-[12px] font-bold text-[#374151] transition-colors hover:border-[#102a43] hover:text-[#102a43] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#d1d5db] disabled:hover:text-[#374151]"
        >
          Clear
        </button>

        <button
          type="button"
          onClick={saveNote}
          disabled={!canSave}
          className="h-8 whitespace-nowrap rounded-md border border-[#102a43] bg-[#102a43] px-4 text-[12px] font-bold text-white transition-colors hover:bg-[#1b3f63] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2f6fed] active:bg-[#0b1f33] disabled:cursor-not-allowed disabled:border-[#d1d5db] disabled:bg-[#e5e7eb] disabled:text-[#9ca3af]"
        >
          {saving ? "Saving…" : "Save note"}
        </button>
      </div>

      <div className="mt-2 max-h-[260px] overflow-auto">
        {saveProblem ? (
          <div
            className="py-1 text-[12px] font-semibold"
            style={{ color: RED }}
          >
            {saveProblem}
          </div>
        ) : null}
        {notes.length === 0 ? (
          <div className="py-2 text-[12px]" style={{ color: MUTED }}>
            {remote && remote.status === "loading"
              ? "Loading…"
              : "No saved notes yet."}
          </div>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="mb-1.5 rounded-md border p-2"
              style={{ borderColor: LINE }}
            >
              <div className="text-[10.5px]" style={{ color: MUTED }}>
                {note.at}
                {note.ctx ? ` · ${note.ctx}` : ""}
              </div>
              <div className="mt-0.5 whitespace-pre-wrap text-[12px]">
                {note.text}
              </div>
              <button
                type="button"
                onClick={() => deleteNote(note.id)}
                className="mt-1 text-[10.5px] font-semibold"
                style={{ color: RED }}
              >
                Delete
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// Fields the screen can edit; used only to paint the "Edited this cycle" green.
const EDIT_FIELDS = [
  "hikeAmount",
  "newRB",
  "allocatedPBAmount",
  "pbInstallment",
  "targetPBNextYear",
  "targetPBCriteria",
  "newTitle",
  "compManagerRemarks",
];

/* ------------------------------------------------------------------
   LAYOUT
   Screen 1 (exactly one viewport): banner + Compensation + Metrics +
   Feedback + Previous / Save & next. It never scrolls.
   The compensation table is measured and scaled to fit the space it
   gets (useFitScale), so nothing overlaps at any resolution.
   Screen 2: Employee History - reached by scrolling the page only.
   If your app header is not 72px tall, change --ds-offset.
   ------------------------------------------------------------------ */
const DS_CSS = `
.ds-root{--ds-offset:66px;margin-top:-6px;height:calc(100dvh - var(--ds-offset));overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:#C4CED6 transparent}
.ds-screen{display:grid;grid-template-rows:auto minmax(0,1fr);row-gap:6px;height:calc(100dvh - var(--ds-offset));min-height:0;overflow:hidden}
.ds-main{display:grid;grid-template-columns:var(--ds-cols);grid-template-rows:minmax(0,1fr);gap:8px;padding:0 12px 4px;min-width:0;min-height:0;overflow:hidden}
.ds-main>*{min-width:0;min-height:0}
.ds-card{display:flex;flex-direction:column;background:#fff;border:1px solid #E3E9EC;border-radius:10px;box-shadow:0 1px 2px rgba(16,42,67,.04);overflow:hidden;min-width:0;min-height:0}
.ds-left{height:100%}
.ds-panel-scroll{position:relative;flex:1 1 0;min-width:0;min-height:0;overflow:hidden}
.ds-fit{position:absolute;top:0;left:0;transform-origin:top left}
/* Exceptional detail has additional fields and must scroll instead of being
   compressed into the Annual one-viewport layout. */
.ds-root.ds-exceptional .ds-panel-scroll{overflow:auto!important}
.ds-root.ds-exceptional .ds-fit{position:relative;top:auto;left:auto;transform-origin:top left}
.ds-foot{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:4px 12px;border-top:1px solid #E3E9EC;background:#fff}
.ds-side,.ds-side *{font-family:"Inter","Segoe UI",system-ui,Arial,sans-serif}
.ds-side{position:relative;min-width:0;min-height:0;overflow:hidden}
.ds-side>.ds-card{width:100%;height:100%}
.ds-side .rp{zoom:.96}
.ds-scroll{min-height:0;overflow:auto;scrollbar-width:thin;scrollbar-color:#C4CED6 transparent}
.ds-hist{margin:0 12px 14px;min-height:240px}
.ds-vbtn{writing-mode:vertical-rl;transform:rotate(180deg)}
.ds-rail{display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:10px;min-width:0;min-height:0}
.ds-tab{writing-mode:vertical-rl;background:${NAVY};color:#fff;border:0;border-radius:8px;padding:14px 7px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
.ds-tab:hover{background:#0c2740}
.ds-marquee{display:inline-block;min-width:max-content;white-space:nowrap;animation:dsBudgetMarquee 28s linear infinite}
.ds-mq-item{display:inline-block}
.ds-mq-item+.ds-mq-item{margin-left:30px}
.ds-mq-dot{font-weight:900;font-size:15px;line-height:1;color:#b42318;margin-right:8px;vertical-align:middle}
.ds-marquee:hover{animation-play-state:paused}
@keyframes dsBudgetMarquee{from{transform:translateX(0)}to{transform:translateX(-100%)}}
.ds-root button{cursor:pointer}
.ds-root button:disabled{cursor:not-allowed}
@media (max-width:999px){
.ds-screen{display:block;height:auto;overflow:visible}
.ds-main{display:flex;flex-direction:column;overflow:visible}
.ds-left{height:calc(100dvh - var(--ds-offset) - 60px);flex:none}
.ds-side{flex:none;min-height:340px}
.ds-rail{flex-direction:row;justify-content:flex-end;flex:none}
.ds-tab{writing-mode:horizontal-tb;padding:7px 14px}
}
`;

const textOrDash = (value) =>
  value !== null && value !== undefined && String(value).trim() !== ""
    ? String(value)
    : "—";

const getCycleName = (value) => {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "string" || typeof value === "number") {
    const text = String(value).trim();
    return /^\d+$/.test(text) ? "" : text;
  }
  if (typeof value === "object") {
    for (const key of [
      "appraisal_cycle_name",
      "cycle_name",
      "cycleName",
      "name",
      "display_value",
      "value",
      "label",
    ]) {
      const name = getCycleName(value[key]);
      if (name) return name;
    }
  }
  return "";
};

// Same record mapping as the Appraisal Sheet's history panel.
const normalizeHistoryRecord = (record) => {
  // Payroll_Data uses fy_year/current_annual_base_pay/total_CTC_with_rewards;
  // older history rows may instead use appraisal_year/base_pay/new_ctc.
  const basePay =
    Number(record?.base_pay ?? record?.current_annual_base_pay) || 0;
  const hike = Number(record?.hike_amount) || 0;
  const year = record?.appraisal_year ?? record?.fy_year;
  const cycleName =
    getCycleName(record?.appraisal_cycle_name) ||
    getCycleName(record?.appraisalCycleName) ||
    getCycleName(record?.cycle_name);
  return {
    cycleName: cycleName || textOrDash(year),
    cycleType: String(
      record?.appraisal_cycle_type ?? record?.cycle_type ?? "",
    ).trim(),
    year: textOrDash(year),
    basePay,
    joiningBonus: Number(record?.joining_bonus) || 0,
    performanceBonus: Number(record?.performance_bonus) || 0,
    retentionBonus:
      record?.retention_bonus !== null &&
      record?.retention_bonus !== undefined &&
      String(record.retention_bonus).trim() !== ""
        ? Number(record.retention_bonus) || 0
        : record?.total_bonus !== null &&
            record?.total_bonus !== undefined &&
            String(record.total_bonus).trim() !== ""
          ? Math.max(
              0,
              (Number(record.total_bonus) || 0) -
                (Number(record.performance_bonus) || 0) -
                (Number(record.joining_bonus) || 0),
            )
          : Math.max(
              0,
              (Number(record?.new_ctc ?? record?.total_CTC_with_rewards) || 0) -
                (Number(record?.new_base_pay) || basePay + hike) -
                (Number(record?.performance_bonus) || 0) -
                (Number(record?.joining_bonus) || 0),
            ),
    totalBonus: Number(record?.total_bonus) || 0,
    hikeAmount: hike,
    title: textOrDash(record?.title ?? record?.new_title ?? record?.newTitle),
    designation:
      record?.designation
        ? String(record.designation)
        : textOrDash(record?.title ?? record?.new_title ?? record?.newTitle),
    rating: record?.rating ? String(record.rating) : "—",
    feedback: record?.manager_rating ? String(record.manager_rating) : "—",
    targetPB:
      Number(
        record?.target_performance_bonus ?? record?.target_performance_agreed,
      ) || 0,
    // A cycle's Total CTC is its own parts added up (new base pay + joining + performance + retention
    // bonus), so the History grid always agrees with the columns beside it. A stored total is shown only
    // when the row has no bonus columns to add up.
    newCTC: (() => {
      const hasParts =
        basePay > 0 &&
        String(record?.performance_bonus ?? "").trim() !== "" &&
        String(record?.retention_bonus ?? "").trim() !== "";
      if (hasParts) {
        return (
          (Number(record?.new_base_pay) || basePay + hike) +
          (Number(record?.joining_bonus) || 0) +
          (Number(record?.performance_bonus) || 0) +
          (Number(record?.retention_bonus) || 0)
        );
      }
      return Number(record?.new_ctc ?? record?.total_CTC_with_rewards) || 0;
    })(),
    newBasePay: Number(record?.new_base_pay) || basePay + hike,
    criteria: record?.target_pb_criteria
      ? String(record.target_pb_criteria)
      : "",
    remarks: record?.comp_manager_remarks
      ? String(record.comp_manager_remarks)
      : record?.remarks
        ? String(record.remarks)
        : "",
  };
};

// Newest cycle first — same ordering as the Appraisal Sheet's history.
const historyYearOrder = (value) => {
  const year = String(value || "").trim();
  const fiscal = year.match(/(?:FY\s*)?(\d{4})\s*[-/–]\s*(\d{2,4})/i);
  if (fiscal) {
    const end =
      fiscal[2].length === 2 ? Number(`20${fiscal[2]}`) : Number(fiscal[2]);
    return end * 100 + 1;
  }
  const fullYear = year.match(/(?:19|20)\d{2}/);
  if (fullYear) return Number(fullYear[0]) * 100;
  const shortYear = year.match(
    /(?:Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Jan|Feb|Mar)[-\s](\d{2})/i,
  );
  if (shortYear) return Number(`20${shortYear[1]}`) * 100;
  return 0;
};

// Sort position of a history row. An Exceptional cycle often has no usable
// year value (shown as a dash), which used to rank it 0 and push it to the
// bottom of the panel. Every cycle name carries its year ("India - Exceptional
// 2028"), so rank all rows by the name's year and use the year column only as
// a fallback; that keeps Exceptional rows on the same scale as Annual rows.
const historyRecordOrder = (record) =>
  historyYearOrder(record?.cycleName) || historyYearOrder(record?.year);

const sortHistoryDesc = (a, b) =>
  historyRecordOrder(b) - historyRecordOrder(a) ||
  // Same year: an exception happens after that year's annual cycle (newer).
  Number(isExceptionRecord(b)) - Number(isExceptionRecord(a)) ||
  String(b.year).localeCompare(String(a.year));

/*
 * Shared page-lifetime history cache. The App starts this request as soon as
 * the user opens Detailed Screen (before the roster finishes loading), and
 * the screen consumes the same promise instead of starting a second request.
 */
const detailHistoryPromises = new Map();

// The employee on screen skips the request queue (it is one small read the user
// is waiting on); neighbours preloaded in the background pass background: true
// and queue normally.
export function prefetchDetailHistory(
  empId,
  { background = false, cycleName = "", fast = false } = {},
) {
  const employeeKey = String(empId || "").trim();
  if (!employeeKey) return Promise.resolve([]);
  const key = `${employeeKey}::${normalizeYearKey(cycleName)}`;
  const existing = detailHistoryPromises.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const params = new URLSearchParams({ emp_id: employeeKey });
    if (cycleName) params.set("cycle_name", cycleName);
    const response = await catalystFetch(
      `${APPRAISAL_HISTORY_API_URL}?${params.toString()}`,
      background && !fast ? {} : { priority: "high" },
    );
    if (!response.ok) {
      throw new Error(`History request failed (${response.status}).`);
    }
    const result = await response.json();
    if (!result?.success) {
      throw new Error(result?.message || "Failed to load history.");
    }
    const records = Array.isArray(result?.data) ? result.data : [];
    return records.map(normalizeHistoryRecord).sort(sortHistoryDesc);
  })();

  detailHistoryPromises.set(key, promise);
  promise.catch(() => {
    if (detailHistoryPromises.get(key) === promise)
      detailHistoryPromises.delete(key);
  });
  return promise;
}

const yearNumberFromCycle = (cycleName) => {
  const match = String(cycleName || "").match(/(\d{2,4})$/);
  if (!match) return null;
  return match[1].length === 2 ? `20${match[1]}` : match[1];
};

// Same "is this the current cycle" rule as the Appraisal Sheet.
const isCurrentYearRecord = (record, currentCycleName = CURRENT_CYCLE) => {
  const cycleKey = normalizeYearKey(record?.cycleName);
  const currentCycleKey = normalizeYearKey(currentCycleName);
  if (cycleKey && currentCycleKey && cycleKey === currentCycleKey) return true;
  if (record?.cycleName && cycleKey && currentCycleKey) return false;
  const year = String(record?.year ?? "").trim();
  const currentYear = yearNumberFromCycle(currentCycleName);
  if (year === currentYear) return true;
  const fiscal = year.match(/(\d{4})\s*[-/–]\s*(\d{2,4})/);
  if (fiscal) {
    const endYear = fiscal[2].length === 2 ? `20${fiscal[2]}` : fiscal[2];
    return endYear === currentYear;
  }
  return normalizeYearKey(year) === currentCycleKey;
};

const HISTORY_COLUMNS = [
  { key: "basePay", label: "Current Base Pay", formula: "(A)" },
  { key: "joiningBonus", label: "Joining Bonus", formula: "(B)" },
  { key: "performanceBonus", label: "Performance Bonus", formula: "(C)" },
  { key: "retentionBonus", label: "Retention Bonus", formula: "(D)" },
  {
    key: "hikeAmount",
    label: "Hike Amount",
    note: "(On Current Base Pay)",
    formula: "(E)",
  },
  { key: "totalBonus", label: "Total Bonus", formula: "(B+C+D)" },
  { key: "newCTC", label: "Total CTC with Rewards", formula: "(A+B+C+D+E)" },
  { key: "targetPB", label: "Target PB", formula: "" },
  { key: "newBasePay", label: "New Base Pay", formula: "(A+E)" },
];
// History column -> Appraisal Sheet field whose Access limit applies to it
// (same map as the Appraisal Sheet history panel). Joining Bonus has no field.
const HISTORY_COLUMN_FIELD = {
  basePay: "currentAnnualBasePay",
  performanceBonus: "allocatedPBAmount",
  retentionBonus: "newRB",
  totalBonus: "totalBonus",
  hikeAmount: "hikeAmount",
  newCTC: "totalCTCWithRewards",
  targetPB: "targetPBNextYear",
  newBasePay: "newBaseSalary",
};
// Names used in the "cannot change" message.
const EDIT_FIELD_LABEL = {
  hikeAmount: "Hike Amount",
  hikePct: "Hike %",
  allocatedPBAmount: "Performance Bonus",
  pbInstallment: "PB Instalment",
  newRB: "Retention Bonus",
  targetPBNextYear: "Target PB for Next Year",
  targetPBCriteria: "Target PB Criteria",
  newTitle: "New Title",
  eligibleForPromotion: "Eligible for Promotion",
  compManagerRemarks: "Comp Manager Remarks",
};
// Fields the side panel / header read; a hidden one is blanked before it is passed on.
const PANEL_FIELDS = [
  "name",
  "designation",
  "reportingManager",
  "compManager",
  "wissenExperience",
  "totalExperience",
  "managerRating",
  "interviewCount",
  "rrPercent",
  "grossMargin",
  "currentAnnualBasePay",
  "targetPBAllocatedForMay",
  "pbToBePaid",
  "rbToBePaid",
  "allocatedPBAmount",
  "newRB",
  "hikeAmount",
  "hikePct",
  "targetPBNextYear",
  "targetPBCriteria",
  "compManagerRemarks",
  "eligibleForPromotion",
  "newTitle",
  "atRisk",
];
// Same grey as ReadOnlyInput: a field you may view but not change.
const lockedStyle = {
  borderColor: "#AEBBC9",
  background: "#D3DBE4",
  color: "#1F2937",
  WebkitTextFillColor: "#1F2937",
  cursor: "not-allowed",
};
const LOCKED_TITLE = "You can view this field but not change it.";

// priorVals()/the live row keep their original order (base, joining, PB, RB,
// total bonus, hike, CTC, target PB, new base); this maps each displayed
// column to its slot there, so Hike Amount shows before Total Bonus.
const HIST_VAL_ORDER = [0, 1, 2, 3, 5, 4, 6, 7, 8];

// Designation for a cycle comes from Feedback & Rating; falls back to the
// history record's own designation so nothing goes blank.
const feedbackDesignation = (items, ...cycleNames) => {
  for (const name of cycleNames) {
    const key = cycleKey(name);
    if (!key) continue;
    const hit = (items || []).find(
      (entry) => cycleKey(entry.cycleName) === key && entry.desig,
    );
    if (hit) return hit.desig;
  }
  return "";
};

const fmt = (n) => formatMoney(Math.round(Number(n) || 0));
const lakhs = (n) => moneyLakhs(Number(n) || 0);
const dash = (v) => (v === null || v === undefined || v === "" ? "—" : v);
const yrs = (v) => {
  const d = dash(v);
  return d === "—" || /yr/i.test(String(d)) ? d : `${d} yrs`;
};
const pctText = (v) => {
  const d = dash(v);
  return d === "—" || /%/.test(String(d)) ? d : `${d}%`;
};
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const signedPct = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
const signedNum = (v) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${fmt(Math.abs(v))}`;
const isBlank = (v) => v === "" || v === null || v === undefined;
// Blank stays blank (like the grid's numeric cells); otherwise format.
const fmtOrBlank = (n) => (isBlank(n) ? "" : fmt(n));
// Parse a formatted amount; an empty input stays "" instead of 0.
const parseAmount = (raw) => {
  const cleaned = plainNumberText(raw ?? "").replace(/[^0-9.]/g, "");
  return cleaned === "" ? "" : Number(cleaned) || 0;
};
const blankStr = (v) => (isBlank(v) ? "" : String(v));
const normalizeYearKey = (y) =>
  cycleNameWithoutLocation(y)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
// Same formulas the history grid already used for prior cycles.
const priorVals = (h) => {
  const tb = (h.performanceBonus || 0) + (h.retentionBonus || 0);
  return [
    h.basePay,
    h.joiningBonus,
    h.performanceBonus,
    h.retentionBonus,
    tb,
    h.hikeAmount,
    (h.newBasePay || 0) + tb,
    h.targetPB,
    h.newBasePay,
  ];
};

// Shared look for editable controls: lightest green with dark, bold-ish text
// so values stay clearly readable; a stronger green once changed this cycle.
const EDITABLE_BG = "#DCF1E3";
const EDITABLE_BORDER = "#86C8A3";
const EDITED_BG = "#BFE5CE";
const EDITED_BORDER = "#3F9A7C";
const editableStyle = {
  borderColor: EDITABLE_BORDER,
  background: EDITABLE_BG,
  color: "#0E2A3B",
  fontWeight: 600,
};
const editedStyle = {
  borderColor: EDITED_BORDER,
  background: EDITED_BG,
  color: "#073B33",
  fontWeight: 700,
};
const fieldStyle = (edited) => (edited ? editedStyle : editableStyle);

const COMP_COLS =
  "minmax(120px,0.95fr) minmax(130px,0.95fr) minmax(170px,1.25fr) minmax(110px,0.75fr)";

// typed text -> number for the live (while typing) calculations; empty = 0.
const draftNum = (s) => {
  const v = parseAmount(s);
  return v === "" ? 0 : v;
};
// tolerant parse ("3,50,000", "₹350000.00", 350000 all work).
const toNum = (v) => {
  const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/* ------------------------------------------------------------------
   useFitScale: measures the natural height of the table and scales it
   so it always fits the box it is given (height AND width). Capped at
   100%, floored at MIN. Re-measures on resize / employee / content change.
   ------------------------------------------------------------------ */
const FIT_BASE_WIDTH = 700;
const FIT_MAX = 1.3; // table may grow past 100% to use spare height
const FIT_MIN = 0.55; // below this the table scrolls instead of shrinking
function useFitScale(ready = true, enabled = true) {
  const boxRef = useRef(null);
  const fitRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [scrolls, setScrolls] = useState(false);
  // Browser zoom at the time the screen opened. Zooming in later makes the window fewer CSS pixels
  // tall; without this the fit-to-height shrink would cancel the zoom (Ctrl + looked dead).
  const baseDprRef = useRef(null);

  useLayoutEffect(() => {
    // The table is only rendered once an employee is available. Re-run when
    // it appears; otherwise the refs are still empty on first mount, nothing
    // is observed, and the table stays at 100% (looks zoomed) forever.
    const box = boxRef.current;
    const fit = fitRef.current;
    if (!ready || !box || !fit) return undefined;
    const calc = () => {
      const needH = fit.offsetHeight || 1; // layout height ignores transforms
      const availH = box.clientHeight;
      const availW = box.clientWidth;
      if (!availH || !availW) return;
      const dpr = window.devicePixelRatio || 1;
      if (baseDprRef.current === null) baseDprRef.current = dpr;
      const zoomIn = Math.max(1, dpr / baseDprRef.current);
      const s = Math.max(
        FIT_MIN,
        Math.min(FIT_MAX, (availH / needH) * zoomIn, availW / FIT_BASE_WIDTH),
      );
      setScale((prev) => (Math.abs(prev - s) > 0.004 ? s : prev));
      // Zoomed in: the table is taller than the panel, so the panel scrolls.
      const tooTall = needH * s > availH + 1;
      setScrolls((prev) => (prev === tooTall ? prev : tooTall));
    };

    // Measure synchronously only on first mount. On employee changes, let the
    // observer measure after layout so this read cannot block the navigation
    // paint with a forced reflow.
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(box);
    ro.observe(fit);
    window.addEventListener("resize", calc);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", calc);
    };
  }, [ready, enabled]);

  return { boxRef, fitRef, scale, scrolls };
}

/* ------------------------------------------------------------------
   SMALL PRESENTATIONAL COMPONENTS
   ------------------------------------------------------------------ */
const BANNER_BTN =
  "min-w-[92px] shrink-0 rounded border border-[#c4ced6] bg-[#eef3f3] px-3 py-1 text-center text-[11px] font-semibold text-[#102a43] hover:bg-[#e4ecec]";

/* Live notices (budget change, bulk edit, data upload, employee status
   change) — the same ones the Appraisal Sheet bell shows. Layout:
   [tag] [marquee] [View budget — only for a budget notice] [Got it].
   "Got it" hides what has been read; a new change brings a new notice. */
function BudgetBanner({ notices, onGotIt, onViewBudget }) {
  // The bar is always shown; with nothing new it says so (no scrolling).
  if (!notices || notices.length === 0) {
    return (
      <div className="flex h-full items-center gap-3 rounded-md border border-[#e3e9ec] bg-white px-3 py-1.5">
        <span className="inline-flex shrink-0 items-center gap-2 text-[12px] font-bold text-[#102a43]">
          <span className="text-[#0b7a75]">●</span>
          Notices
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] text-[#5f7482]">
          No new notices for this cycle. Budget changes, bulk edits, uploads and
          status changes will appear here.
        </span>
      </div>
    );
  }

  const first = notices[0];
  const label =
    notices.length > 1 ? `${first.tag} +${notices.length - 1}` : first.tag;
  const noticeText = notices
    .map((n) => (n.sub ? `${n.text} (${n.sub})` : n.text))
    .join("   •   ");
  const hasBudget = notices.some((n) => n.kind === "budget");

  // Same size and look as the notice on the Appraisal Sheet.
  return (
    <div className="flex h-full items-center gap-3 rounded-md border border-[#e3e9ec] bg-white px-3 py-1.5">
      <span className="inline-flex shrink-0 items-center gap-2 text-[12px] font-bold text-[#102a43]">
        <span className="text-[#b42318]">▲</span>
        {label}
      </span>
      <span
        className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[12px] text-[#3e4c59]"
        aria-label={noticeText}
      >
        {/* Speed follows the text length (about 30px a second), so a long list is no faster than a short one. */}
        <span
          className="ds-marquee"
          style={{
            animationDuration: `${Math.max(28, Math.ceil(noticeText.length * 0.2))}s`,
          }}
        >
          {notices.map((n, i) => (
            <span key={i} className="ds-mq-item">
              <b className="ds-mq-dot" aria-hidden="true">
                ●
              </b>
              {n.sub ? `${n.text} (${n.sub})` : n.text}
            </span>
          ))}
        </span>
      </span>
      {hasBudget && (
        <button type="button" onClick={onViewBudget} className={BANNER_BTN}>
          View budget
        </button>
      )}
    </div>
  );
}

/* My notes button for the blue employee bar. The popover is drawn through a
   portal (fixed position) because the card around the bar clips overflow. */
function NotesButton({ employee }) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [anchor, setAnchor] = useState({ top: 0, right: 0 });
  const btnRef = useRef(null);

  const techEd = useIsTechEdLogin();
  const [location] = useSelectedLocation();
  const remote = useRemoteDetailNotes(techEd, location);
  const reloadRemote = remote ? remote.reload : null;

  // The pop-up keeps its own copy; read the account again once it closes so
  // the count on the button matches.
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !notesOpen && reloadRemote) reloadRemote();
    wasOpenRef.current = notesOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notesOpen]);

  const notesCount = useMemo(() => {
    if (remote) return remote.notes.length;
    const saved = readStore(NOTES_KEY, []);
    return Array.isArray(saved) ? saved.length : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notesOpen, remote ? remote.notes : null]);

  useEffect(() => {
    if (!notesOpen) return undefined;
    const handleOutside = (event) => {
      if (!event.target?.closest?.("[data-detail-notes]")) setNotesOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [notesOpen]);

  const toggle = () => {
    if (!notesOpen && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setAnchor({
        top: r.bottom + 6,
        right: Math.max(8, window.innerWidth - r.right),
      });
    }
    setNotesOpen((previous) => !previous);
  };

  return (
    <div className="shrink-0" data-detail-notes>
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        aria-expanded={notesOpen}
        className="inline-flex h-6 items-center whitespace-nowrap rounded-md border border-white/40 bg-white/10 px-2.5 text-[11.5px] font-bold text-white hover:bg-white/20"
        style={{ fontFamily: FONT }}
      >
        ✎ My notes
        {notesCount > 0 && (
          <span className="ml-1.5 rounded-[9px] bg-white px-1.5 text-[10.5px] font-extrabold text-[#102a43]">
            {notesCount}
          </span>
        )}
      </button>
      {notesOpen &&
        createPortal(
          <div
            data-detail-notes
            style={{
              position: "fixed",
              top: anchor.top,
              right: anchor.right,
              zIndex: 400,
            }}
          >
            <NotesPopover
              floating
              onClose={() => setNotesOpen(false)}
              contextLabel={
                employee
                  ? `${employee.name} (${employee.empId}) · ${CURRENT_CYCLE}`
                  : `Detailed Screen · ${CURRENT_CYCLE}`
              }
            />
          </div>,
          document.body,
        )}
    </div>
  );
}

function CompHead({ children }) {
  return (
    <div
      style={{
        background: SOFT,
        color: INK,
        fontWeight: 700,
        fontSize: "14.5px",
        padding: "4px 10px",
        borderBottom: `1px solid ${LINE}`,
        borderRight: `1px solid ${LINE}`,
      }}
    >
      {children}
    </div>
  );
}

function Cell({ children, strong, align }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: align === "right" ? "flex-end" : "stretch",
        gap: 2,
        padding: strong ? "4px 10px" : "3px 8px",
        fontSize: "14px",
        borderBottom: `1px solid ${LINE}`,
        borderRight: `1px solid ${LINE}`,
        minWidth: 0,
        fontWeight: strong ? 700 : 400,
        color: INK,
      }}
    >
      {children}
    </div>
  );
}

function ReadOnlyInput({ value, bold, tall = false }) {
  return (
    <input
      type="text"
      readOnly
      disabled
      value={value}
      className="h-[30px] w-full min-w-0 rounded border px-2.5 text-[12.5px]"
      style={{
        borderColor: "#AEBBC9",
        background: "#D3DBE4",
        color: "#1F2937",
        WebkitTextFillColor: "#1F2937",
        fontWeight: bold ? 800 : 400,
      }}
    />
  );
}

function EditInput({
  value,
  defaultValue,
  onLive,
  onCommit,
  edited,
  invalid = false,
  className = "",
  locked = false,
}) {
  const controlled = value !== undefined;
  const valueProps = controlled ? { value } : { defaultValue };
  return (
    <input
      type="text"
      inputMode="decimal"
      {...valueProps}
      disabled={locked}
      readOnly={locked}
      title={locked ? LOCKED_TITLE : undefined}
      onChange={(e) => {
        // Numbers only: drop letters/symbols, keep digits, commas and one dot.
        const raw = e.target.value;
        let clean = raw.replace(/[^0-9.,]/g, "");
        const firstDot = clean.indexOf(".");
        if (firstDot > -1)
          clean =
            clean.slice(0, firstDot + 1) +
            clean.slice(firstDot + 1).replace(/\./g, "");
        if (clean !== raw) e.target.value = clean;
        if (onLive) onLive(clean);
      }}
      onBeforeInput={(e) => {
        if (e.data && /[^0-9.,]/.test(e.data)) e.preventDefault();
      }}
      onPaste={(e) => {
        const t = (e.clipboardData?.getData("text") || "").trim();
        if (/[^0-9.,]/.test(t)) e.preventDefault();
      }}
      onBlur={(e) => {
        // An emptied field (or a lone "." / ",") becomes 0 instead of
        // staying blank, so nothing downstream ever sees an empty value.
        let committed = e.target.value;
        if (parseAmount(committed) === "") committed = "0";
        if (!controlled) {
          e.target.value = fmtOrBlank(parseAmount(committed));
        }
        if (onCommit) onCommit(committed);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={`h-[30px] w-full min-w-0 rounded border px-2.5 text-[12.5px] outline-none focus:border-[#0B7A75] ${className}`}
      style={
        locked
          ? lockedStyle
          : invalid
            ? {
                ...fieldStyle(edited),
                borderColor: "#C0392B",
                background: "#FDECEA",
                color: "#7A1F14",
              }
            : fieldStyle(edited)
      }
      aria-invalid={invalid || undefined}
    />
  );
}

function CompRow({ label, current, children, diffNode, diffText, muted }) {
  return (
    <>
      <Cell strong>{label}</Cell>
      <Cell>
        <ReadOnlyInput value={current} />
      </Cell>
      <Cell>{children}</Cell>
      <Cell align="right">
        {diffNode ?? (
          <span style={{ color: muted ? MUTED : INK, fontSize: 12.5 }}>
            {diffText}
          </span>
        )}
      </Cell>
    </>
  );
}

function PayRow({
  label,
  floorAmount,
  month,
  floorCaptionPrefix,
  diffValue,
  instalmentSelect,
  error,
  children,
}) {
  const color = diffValue < 0 ? RED : diffValue > 0 ? GREEN : MUTED;
  return (
    <>
      <Cell strong>{label}</Cell>
      <Cell>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) 84px",
            gap: 6,
          }}
        >
          <ReadOnlyInput value={fmt(floorAmount)} />
          <ReadOnlyInput value={month || "—"} />
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0,1fr) 84px",
            gap: 6,
            fontSize: 11.5,
            color: MUTED,
          }}
        >
          <span style={{ whiteSpace: "nowrap" }}>
            {floorCaptionPrefix} to be Paid
          </span>
          <span style={{ whiteSpace: "nowrap" }}>
            Month ({floorCaptionPrefix})
          </span>
        </div>
      </Cell>
      <Cell>
        <div className="flex items-center gap-1.5">
          {children}
          {instalmentSelect}
        </div>
        <div
          role={error ? "alert" : undefined}
          style={{
            fontSize: 11.5,
            color: error ? RED : MUTED,
            fontWeight: error ? 700 : 400,
          }}
        >
          {error || `Preloaded · cannot be less than ${fmt(floorAmount)}`}
        </div>
      </Cell>
      <Cell align="right">
        <span style={{ color, fontWeight: 800, fontSize: 13 }}>
          {signedNum(diffValue)}
        </span>
        <span style={{ color: MUTED, fontSize: 11.5 }}>vs to be paid</span>
      </Cell>
    </>
  );
}

function HikeDiffInputs({
  edited,
  amountValue,
  pctValue,
  onLiveAmount,
  onLivePct,
  onHikeAmount,
  onHikePct,
}) {
  const lab = { fontSize: 11.5, color: MUTED, textAlign: "right" };
  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <span style={lab}>Hike Amount</span>
      <EditInput
        value={amountValue}
        onLive={onLiveAmount}
        onCommit={onHikeAmount}
        edited={edited}
      />
      <span style={lab}>Hike%</span>
      <EditInput
        value={pctValue}
        onLive={onLivePct}
        onCommit={onHikePct}
        edited={edited}
      />
    </div>
  );
}

/* ---- Detail-screen field table: Description | Previous year | This year | Diff ---- */
const FIELD_COLS =
  "minmax(150px,0.9fr) minmax(200px,1.2fr) minmax(280px,1.9fr) minmax(100px,0.6fr)";
// One extra column per exception cycle, between Current and Proposed.
const fieldCols = (excCount) =>
  [
    "minmax(150px,0.9fr)",
    "minmax(200px,1.2fr)",
    ...Array(excCount).fill("minmax(180px,1.1fr)"),
    "minmax(280px,1.9fr)",
    "minmax(100px,0.6fr)",
  ].join(" ");

function FieldHead({ children, right, exc }) {
  return (
    <div
      style={{
        background: exc ? "#FBF3E6" : "#F4F7FA",
        color: exc ? EXCEPTION_NAME : MUTED,
        fontWeight: 700,
        fontSize: 11.5,
        letterSpacing: ".04em",
        textTransform: "uppercase",
        padding: "11px 12px",
        textAlign: right ? "right" : "left",
        borderBottom: `1px solid ${LINE}`,
        borderRight: right ? "none" : `1px solid ${LINE}`,
      }}
    >
      {children}
    </div>
  );
}

function FieldCell({ children, label, right, last, exc }) {
  return (
    <div
      style={{
        background: exc ? EXCEPTION_ROW_BG : undefined,
        display: "flex",
        flexDirection: "column",
        justifyContent: label ? "flex-start" : "center",
        alignItems: right ? "flex-end" : "stretch",
        gap: 3,
        padding: label ? "8px 12px" : "6px 10px",
        minWidth: 0,
        fontSize: label ? 13 : 12.5,
        lineHeight: label ? 1.2 : undefined,
        fontWeight: label ? 700 : 400,
        color: INK,
        borderBottom: `1px solid ${LINE}`,
        borderRight: last ? "none" : `1px solid ${LINE}`,
      }}
    >
      {children}
    </div>
  );
}

const subNote = { fontSize: 10.5, color: MUTED, lineHeight: 1.3 };

// Green / red signed difference with a small caption underneath.
function DiffValue({ value, caption }) {
  if (value === null || value === undefined) return null;
  const color = value < 0 ? RED : value > 0 ? GREEN : MUTED;
  return (
    <>
      <span style={{ color, fontWeight: 600, fontSize: 14.5 }}>
        {signedNum(value)}
      </span>
      {caption ? <span style={subNote}>{caption}</span> : null}
    </>
  );
}

function FieldRow({ label, prev, children, diff, exc = [], hidePrev = false }) {
  return (
    <>
      <FieldCell label>{label}</FieldCell>
      <FieldCell>{hidePrev ? null : prev}</FieldCell>
      {exc.map((node, i) => (
        <FieldCell key={i} exc>
          {hidePrev ? null : node}
        </FieldCell>
      ))}
      <FieldCell>{children}</FieldCell>
      <FieldCell right last>
        {diff}
      </FieldCell>
    </>
  );
}

function HistCell({ value, prev, exc = false }) {
  const hasPrev = prev !== undefined && prev !== null;
  // "new" = no earlier cycle (the oldest row). An earlier value of 0 shows a
  // percentage (+100.00%) like every other row.
  const pct = hasPrev
    ? prev
      ? ((value - prev) / prev) * 100
      : Number(value) > 0
        ? 100
        : Number(value) < 0
          ? -100
          : 0
    : null;
  const color = pct === null ? MUTED : pct > 0 ? GREEN : pct < 0 ? RED : MUTED;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        textAlign: "right",
        padding: "4px 6px",
        lineHeight: 1.15,
        borderRight: `1px solid ${LINE}`,
        minWidth: 0,
      }}
    >
      <div
        style={{
          color: exc ? EXCEPTION_TEXT : INK,
          fontStyle: exc ? "italic" : undefined,
        }}
      >
        {fmt(value)}
      </div>
      {pct !== null ? (
        <div style={{ fontSize: 10.5, color, fontWeight: 600 }}>
          {pct >= 0 ? "+" : "−"}
          {Math.abs(pct).toFixed(2)}%
        </div>
      ) : (
        <div style={{ fontSize: 10.5, color: MUTED, fontWeight: 600 }}>new</div>
      )}
    </div>
  );
}

// Shared look of the text cells (cycle name / designation) in the history grid.
const histTextCell = (extra = {}) => ({
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  padding: "4px 6px",
  lineHeight: 1.15,
  overflowWrap: "anywhere",
  borderRight: `1px solid ${LINE}`,
  minWidth: 0,
  ...extra,
});

// Column widths (percent) are state: see useColumnResize in the page.
const histGrid = (widths) => widths.map((w) => `${w}%`).join(" ");

/* ------------------------------------------------------------------
   PAGE
   ------------------------------------------------------------------ */
// renderBeforeHistory(employee): optional block shown above the employee
// history, used by cycle-specific screens (components/exceptional).
export function DetailScreenPage({ onViewBudget, renderBeforeHistory, exceptionalMode = false, exceptionalData = {}, onExceptionalSave, onExceptionalSendForApproval, onExceptionalWithdraw, exceptionalRequests = [], exceptionalRequestStatus = "", exceptionalSaving = false, exceptionalSending = false, exceptionalWithdrawing = false, onExceptionalReview, exceptionalReviewing = false } = {}) {
  const {
    rows: liveRows,
    audit,
    updateCell,
    updateLinkedCells,
    readOnlyCycle,
  } = useAppraisal();
  const cachedAudit = useDeferredValue(audit);
  const budgetContext = useBudget();

  // Detailed Screen reads the already-loaded Appraisal Sheet roster directly.
  // Do not defer this data: the selected employee must resolve from the current
  // in-memory rows immediately when the user navigates.
  const cachedLiveRows = liveRows;
  const currentCycleName = useCurrentCycleName() || CURRENT_CYCLE;
  const {
    currentUser,
    isHR,
    totals: budgetMasterTotals,
    loading: budgetLoading,
    error: budgetError,
  } = budgetContext;
  const catalystUser = useCatalystUser();
  const { effectiveId, actualId } = useViewAs();

  // Access rules (permissive when accessapi is unavailable): Access -> Fields tab,
  // "Detailed Screen". Hidden = not drawn, Read = grey and not editable.
  const access = useAccess();
  const detailEditable =
    access.canScreen("detailScreen", "edit") && !readOnlyCycle;
  const hid = (key) => access.isHidden(key);
  const canEditF = (key) => detailEditable && access.canEditField(key);
  const hikeEditable = canEditF("hikeAmount") && canEditF("hikePct");
  const titleEditable =
    canEditF("newTitle") && canEditF("eligibleForPromotion");
  const [blockedMsg, setBlockedMsg] = useState("");

  const isCompManagerPreview =
    effectiveId === "compmanager" && actualId === "teched";
  const role = String(catalystUser?.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");

  // The backend already scopes rows to what this login may see. Like the
  // Appraisal Sheet, only Active + Eligible employees are listed here, so the
  // count matches the sheet (not the whole employee master).
  // Keep the employee order stable across ordinary field edits. The Appraisal
  // Sheet roster is shared in memory; changing a salary/feedback field must not
  // re-filter and re-sort the complete team before the next employee can render.
  const rosterOrderKey = useMemo(
    () =>
      (cachedLiveRows || [])
        .map((row) =>
          [
            row.id,
            row.empId,
            String(row.status || "")
              .trim()
              .toLowerCase(),
            String(row.eligibility || "")
              .trim()
              .toLowerCase(),
            row.compManagerDisplay || row.compManager || "",
          ].join(":"),
        )
        .join("|"),
    [cachedLiveRows],
  );

  const orderedEmployeeIds = useMemo(
    () =>
      (cachedLiveRows || [])
        .filter(
          (row) =>
            String(row.status || "")
              .trim()
              .toLowerCase() === "active" &&
            String(row.eligibility || "")
              .trim()
              .toLowerCase() === "eligible" &&
            (!isCompManagerPreview ||
              currentUserMatchesManager(
                row.compManagerDisplay || row.compManager,
                catalystUser,
                cachedLiveRows || [],
              )),
        )
        .sort((a, b) =>
          DETAIL_EMPLOYEE_COLLATOR.compare(
            String(a.empId || ""),
            String(b.empId || ""),
          ),
        )
        .map((row) => row.id),
    [rosterOrderKey, isCompManagerPreview, catalystUser],
  );

  const rows = useMemo(() => {
    const byId = new Map((cachedLiveRows || []).map((row) => [row.id, row]));
    return orderedEmployeeIds.map((id) => byId.get(id)).filter(Boolean);
  }, [cachedLiveRows, orderedEmployeeIds]);
  const isScopedToTeam = isTechEd || rows.length > 0;

  // Budget summary shown beside the notice (same numbers as the Appraisal Sheet).
  const budgetConsumed = useMemo(() => sumBudgetConsumed(rows), [rows]);
  const budgetTargetPB = useMemo(() => sumTargetPB(rows), [rows]);
  // Tech-Ed and Comp Manager logins: "Budget Allocated" is the Budget
  // Distribution screen's "Updated Budget". Everyone else (HR) keeps the
  // organisation Budget Master figure.
  const distributionBudget = useDistributionBudget();
  const { allocated: budgetAllocated, isEstimate: budgetIsEstimate } =
    distributionBudget.applies
      ? { allocated: distributionBudget.updatedBudget, isEstimate: false }
      : resolveBudgetAllocated({
          totals: budgetMasterTotals,
          loading: budgetLoading,
          error: budgetError,
        });

  const [index, setIndex] = useState(0);
  const [search, setSearch] = useState("");
  const [historyByEmpId, setHistoryByEmpId] = useState({});
  const historyPromiseRef = useRef(new Map());

  // Layout-only state (no effect on data)
  const { notices: sharedNotices, dismissAll: dismissLiveNotices } =
    useNotices();
  // Tech-Ed viewing as Comp Manager: add the "Budget changed" notice (see notices.js).
  const liveNotices = useMemo(
    () => withPreviewBudgetNotice(sharedNotices, distributionBudget),
    [sharedNotices, distributionBudget],
  );
  const [cardOpen, setCardOpen] = useState(true);
  const [feedbackWidth, setFeedbackWidth] = useState(330);

  // The side panel may grow only up to the divider between "Budget Allocated"
  // and "Consumed" in the budget bar above. Measure it, and keep re-measuring
  // when the window or the bar changes size.
  const mainRef = useRef(null);
  const allocatedRef = useRef(null);
  const [panelMax, setPanelMax] = useState(720);
  const hasEmployee = Boolean(
    rows[Math.min(index, Math.max(rows.length - 1, 0))],
  );
  useLayoutEffect(() => {
    const main = mainRef.current;
    const cell = allocatedRef.current;
    if (!main || !cell) return undefined;
    const measure = () => {
      const padRight = parseFloat(getComputedStyle(main).paddingRight) || 0;
      const right = main.getBoundingClientRect().right - padRight;
      const divider = cell.getBoundingClientRect().right;
      const next = Math.max(PANEL_MIN_W, Math.floor(right - divider));
      setPanelMax((prev) => (prev === next ? prev : next));
    };
    measure();
    window.addEventListener("resize", measure);
    let ro = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(main);
      ro.observe(cell);
    }
    return () => {
      window.removeEventListener("resize", measure);
      if (ro) ro.disconnect();
    };
  }, [hasEmployee, cardOpen, liveNotices.length]);
  const panelWidth = Math.max(PANEL_MIN_W, Math.min(feedbackWidth, panelMax));
  const baselineRef = useRef({});

  // What the user is typing right now (per employee), used only to show
  // live values. Saving still happens on blur exactly as before.
  const [draftState, setDraftState] = useState({ id: null });
  // Whatever the CTC formula adds beyond Base + PB + RB, frozen per employee.
  const ctcOffsetRef = useRef({});

  useEffect(() => {
    setIndex(0);
    setSearch("");
  }, [currentUser.name]);

  // Open on the person selected in the Appraisal Sheet, and keep that
  // selection in sync as the user moves between employees here.
  const [selectionSynced, setSelectionSynced] = useState(false);

  const sharedSelectedEmpId = getSelectedEmpId().toLowerCase();
  const preferredIndex = sharedSelectedEmpId
    ? rows.findIndex(
        (row) =>
          String(row.empId || "")
            .trim()
            .toLowerCase() === sharedSelectedEmpId,
      )
    : -1;

  useEffect(() => {
    if (selectionSynced || !rows.length) return;
    if (preferredIndex > -1) setIndex(preferredIndex);
    setSelectionSynced(true);
  }, [rows, selectionSynced, preferredIndex]);

  // Resolve the remembered employee during the first render with roster data.
  // This avoids briefly loading history for row 1 before switching to the
  // employee the user actually selected on the Appraisal Sheet.
  const activeIndex = selectionSynced
    ? index
    : preferredIndex > -1
      ? preferredIndex
      : 0;
  const baseEmployee = rows[Math.min(activeIndex, rows.length - 1)] || rows[0];
  const exceptionalAppraisalRecord = useMemo(() => {
    if (!exceptionalMode || !baseEmployee) return {};
    const key = String(baseEmployee.empId || "").trim().toLowerCase();
    return (exceptionalData.appraisal || []).find((record) => String(record.emp_id || "").trim().toLowerCase() === key) || {};
  }, [exceptionalMode, exceptionalData.appraisal, baseEmployee?.empId]);
  const exceptionalBonusRecords = useMemo(() => {
    if (!exceptionalMode || !baseEmployee) return [];
    const key = String(baseEmployee.empId || "").trim().toLowerCase();
    return (exceptionalData.bonuses || []).filter((record) => String(record.emp_id || "").trim().toLowerCase() === key);
  }, [exceptionalMode, exceptionalData.bonuses, baseEmployee?.empId]);
  const exceptionalPBSummary = useMemo(() => exceptionalMode
    ? getExceptionalBonusSummary({ ...baseEmployee, empId: baseEmployee?.empId, appraisalRecord: exceptionalAppraisalRecord, bonusRecords: exceptionalBonusRecords }, "PB")
    : null, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalBonusRecords]);
  const exceptionalRBSummary = useMemo(() => exceptionalMode
    ? getExceptionalBonusSummary({ ...baseEmployee, empId: baseEmployee?.empId, appraisalRecord: exceptionalAppraisalRecord, bonusRecords: exceptionalBonusRecords }, "RB")
    : null, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalBonusRecords]);
  const exceptionalPBMonth = exceptionalPBSummary?.requestRecords[0]?.payment_month ||
    exceptionalPBSummary?.annualRecords.find((record) => !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()))?.payment_month || baseEmployee?.monthPB || "";
  const exceptionalRBMonth = exceptionalRBSummary?.requestRecords[0]?.payment_month ||
    exceptionalRBSummary?.annualRecords.find((record) => !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()))?.payment_month || baseEmployee?.monthRB || "";
  const employee = useMemo(() => {
    if (!exceptionalMode || !baseEmployee) return baseEmployee;
    return {
      ...baseEmployee,
      hikeAmount: Number(exceptionalAppraisalRecord.hike_amount) || 0,
      hikePct: Number(exceptionalAppraisalRecord.hike_percentage) || 0,
      targetPBNextYear: Number(exceptionalAppraisalRecord.target_pb_next_year) || 0,
      newTitle: exceptionalAppraisalRecord.new_title || "",
      allocatedPBAmount: Number(exceptionalPBSummary?.newAmount) || 0,
      newRB: Number(exceptionalRBSummary?.newAmount) || 0,
      monthPB: exceptionalPBMonth,
      monthRB: exceptionalRBMonth,
      retentionPeriodMonths: exceptionalRBSummary?.repay ? Number(exceptionalRBSummary?.retention) || 0 : 0,
      repayIfLeaves: Boolean(exceptionalRBSummary?.repay),
    };
  }, [exceptionalMode, baseEmployee, exceptionalAppraisalRecord, exceptionalPBSummary, exceptionalRBSummary, exceptionalPBMonth, exceptionalRBMonth]);
  const currentExceptionalRequest = exceptionalMode
    ? (exceptionalRequests || []).find((request) =>
        String(request.emp_id || request.empId || "").trim().toLowerCase() === String(employee?.empId || "").trim().toLowerCase()
      ) || {}
    : {};
  const currentExceptionalRequestStatus = String(currentExceptionalRequest.request_status || exceptionalRequestStatus || "");

  useEffect(() => {
    if (selectionSynced && employee?.empId) {
      setSelectedEmpId(employee.empId);
    }
  }, [selectionSynced, employee?.empId]);
  // The side panel reads many fields: blank the ones this login may not see.
  const panelEmployee = useMemo(() => {
    if (!employee) return employee;
    const out = { ...employee };
    PANEL_FIELDS.forEach((key) => {
      if (access.isHidden(key)) out[key] = undefined;
    });
    return out;
  }, [employee, access]);
  const feedbackData = useEmployeeFeedback(employee?.empId);
  // History columns: a column whose field is Hidden is not drawn, and the widths
  // restart from the defaults whenever the set of columns changes.
  const histShowDesignation = !hid("designation");
  const histShown = HISTORY_COLUMNS.map((col, j) => ({
    col,
    slot: HIST_VAL_ORDER[j],
  })).filter(({ col }) => !hid(HISTORY_COLUMN_FIELD[col.key]));
  const histSig = `detail-history|${histShowDesignation ? "d" : "-"}|${histShown
    .map(({ col }) => col.key)
    .join(",")}`;
  const histDefaults = useMemo(() => {
    const lead = histShowDesignation ? [9, 10] : [9];
    if (!histShown.length) return lead.map(() => 100 / lead.length);
    const rest = 100 - lead.reduce((a, b) => a + b, 0);
    return [...lead, ...histShown.map(() => rest / histShown.length)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [histSig]);
  const {
    widths: histWidths,
    startResize: startHistResize,
    reset: resetHistWidths,
  } = useColumnResize(histDefaults, histSig);
  const histGridRef = useRef(null);

  // Measure + scale the compensation table so it fits one screen.
  const { boxRef, fitRef, scale, scrolls } = useFitScale(Boolean(employee), !exceptionalMode);

  // Remember each employee's values when first shown, so edits can be highlighted.
  if (employee && !baselineRef.current[employee.id]) {
    const snap = {};
    EDIT_FIELDS.forEach((f) => {
      snap[f] = employee[f];
    });
    baselineRef.current[employee.id] = snap;
  }

  const isEdited = (field) => {
    if (!employee) return false;
    const base = baselineRef.current[employee.id];
    if (!base) return false;
    return blankStr(base[field]) !== blankStr(employee[field]);
  };

  const loadHistory = useCallback(
    (empId) => {
      const employeeKey = String(empId || "").trim();
      if (!employeeKey) return Promise.resolve([]);
      const requestKey = `${employeeKey}::${normalizeYearKey(currentCycleName)}`;

      const existing = historyPromiseRef.current.get(requestKey);
      if (existing) return existing;

      setHistoryByEmpId((prev) => ({
        ...prev,
        [employeeKey]: { loading: true, data: [], error: "" },
      }));

      const promise = prefetchDetailHistory(employeeKey, {
        cycleName: currentCycleName,
      });
      historyPromiseRef.current.set(requestKey, promise);
      promise
        .then((data) => {
          // Never keep an empty answer; ask the server again next time.
          if (!data.length) {
            historyPromiseRef.current.delete(requestKey);
            detailHistoryPromises.delete(requestKey);
          }
          setHistoryByEmpId((prev) => ({
            ...prev,
            [employeeKey]: { loading: false, data, error: "" },
          }));
        })
        .catch((error) => {
          historyPromiseRef.current.delete(requestKey);
          setHistoryByEmpId((prev) => ({
            ...prev,
            [employeeKey]: {
              loading: false,
              data: [],
              error: error?.message || "Unable to load history.",
            },
          }));
        });
      return promise;
    },
    [currentCycleName],
  );

  const employeeAt = (offset) => {
    const at = Math.min(activeIndex, rows.length - 1) + offset;
    return at >= 0 && at < rows.length ? rows[at] : null;
  };
  const nextEmpId = String(employeeAt(1)?.empId || "").trim();
  const prevEmpId = String(employeeAt(-1)?.empId || "").trim();
  useEffect(() => {
    if (!employee?.empId) return undefined;
    let cancelled = false;
    // Once this employee's history is in, preload the next and previous
    // employees' history in the background so "Save & next" / "Previous"
    // open without "Loading history…".
    loadHistory(employee.empId)
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        [nextEmpId, prevEmpId].forEach((id) => {
          if (id)
            prefetchDetailHistory(id, {
              background: true,
              cycleName: currentCycleName,
            }).catch(() => {});
        });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.empId, loadHistory]);

  const empKey = employee ? String(employee.empId || "").trim() : "";
  const historyState = historyByEmpId[empKey];
  const historyRecords = historyState?.data || [];

  // Older cycles only (the current one is the live card), exactly like the
  // Appraisal Sheet: nothing is dropped or merged, newest first.
  const priorCycles = useMemo(() => {
    const legacyKey = normalizeYearKey(CURRENT_CYCLE);
    const currentKey = normalizeYearKey(currentCycleName);
    return historyRecords.filter(
      (record) =>
        !isCurrentYearRecord(record, currentCycleName) &&
        !(
          legacyKey !== currentKey &&
          normalizeYearKey(record.cycleName) === legacyKey
        ),
    );
  }, [historyRecords, currentCycleName]);

  // Exception cycles are listed but are not "last year": every comparison below
  // (history %, vs last year, flags) uses the last NORMAL cycle.
  const normalPrior = useMemo(
    () => priorCycles.filter((record) => !isExceptionRecord(record)),
    [priorCycles],
  );

  // Exceptions newer than the last normal cycle (newest first). The latest
  // one's New Base Pay is this cycle's Current Base Pay. No exception: null,
  // and everything below behaves exactly as before.
  const exceptionBase = useMemo(() => {
    const last = normalPrior[0];
    const at = last ? priorCycles.indexOf(last) : priorCycles.length;
    const newer = priorCycles.slice(0, at).filter(isExceptionRecord);
    return Number(newer[0]?.newBasePay) > 0
      ? Number(newer[0].newBasePay)
      : null;
  }, [priorCycles, normalPrior]);

  // The employee as the calculations should see it.
  const calcEmployee = useMemo(() => {
    if (!employee) return employee;
    if (exceptionBase === null) return employee;
    if (Number(employee.currentAnnualBasePay) === exceptionBase)
      return employee;
    return { ...employee, currentAnnualBasePay: exceptionBase };
  }, [employee, exceptionBase]);

  const derived = useMemo(() => {
    if (!calcEmployee) return null;
    return {
      totalPB: totalOfPB(calcEmployee),
      bonus: calcTotalBonus(calcEmployee),
      newBase: newBaseSalary(calcEmployee),
      totalCtc: totalCTCWithRewards(calcEmployee),
    };
  }, [calcEmployee]);

  /* ---- live (while typing) values ----------------------------------- */
  if (employee && derived && ctcOffsetRef.current[employee.id] === undefined) {
    ctcOffsetRef.current[employee.id] = exceptionalMode
      ? 0
      : derived.totalCtc -
        derived.newBase -
        (Number(employee.allocatedPBAmount) || 0) -
        (Number(employee.newRB) || 0);
  }

  const draft = employee && draftState.id === employee.id ? draftState : {};
  const setDraft = (patch) =>
    setDraftState((prev) => ({
      ...(prev.id === employee.id ? prev : {}),
      ...patch,
      id: employee.id,
    }));
  const clearDraft = (keys) =>
    setDraftState((prev) => {
      if (prev.id !== employee.id) return prev;
      const next = { ...prev };
      keys.forEach((k) => {
        delete next[k];
      });
      return next;
    });

  // Current base pay used by every hike calculation.
  const baseNow =
    toNum(calcEmployee?.currentAnnualBasePay) ||
    (derived ? toNum(derived.newBase) - toNum(employee?.hikeAmount) : 0);

  // Validation messages for the PB / RB proposed fields, plus a counter that
  // remounts a field so a rejected value snaps back to the last good one.
  const [hikeErr, setHikeErr] = useState("");
  useEffect(() => {
    setHikeErr("");
    setBlockedMsg("");
  }, [employee?.id]);
  const HIKE_MAX_MSG = "Hike % cannot exceed 100%.";
  const HIKE_EMPTY_MSG =
    "The hike cannot be empty. Enter 0 if you want no hike. Not saved.";
  const [payErr, setPayErr] = useState({ pb: "", rb: "" });
  const [payReset, setPayReset] = useState({ pb: 0, rb: 0 });
  useEffect(() => {
    setPayErr({ pb: "", rb: "" });
  }, [employee?.id]);

  // Proposed PB / RB start from the Appraisal Sheet's "PB to be Paid" /
  // "RB to be Paid" until a value has been entered for this employee.
  const proposedPB = !employee
    ? 0
    : isBlank(employee.allocatedPBAmount)
      ? hid("pbToBePaid")
        ? 0
        : employee.pbToBePaid
      : employee.allocatedPBAmount;
  const proposedRB = !employee
    ? 0
    : isBlank(employee.newRB)
      ? hid("rbToBePaid")
        ? 0
        : employee.rbToBePaid
      : employee.newRB;
  const livePB = !employee
    ? 0
    : draft.pbStr !== undefined
      ? draftNum(draft.pbStr)
      : Number(proposedPB) || 0;
  const liveRB = !employee
    ? 0
    : draft.rbStr !== undefined
      ? draftNum(draft.rbStr)
      : Number(proposedRB) || 0;
  const liveBase =
    !employee || !derived
      ? 0
      : draft.baseStr !== undefined
        ? draftNum(draft.baseStr)
        : derived.newBase;
  const liveCtc =
    employee && derived
      ? liveBase + livePB + liveRB + (ctcOffsetRef.current[employee.id] || 0)
      : 0;

  // Live figures for the "Apr-26 ★" row in Employee History.
  const liveHist =
    employee && derived
      ? {
          pbTotal:
            derived.totalPB +
            (livePB - (Number(employee.allocatedPBAmount) || 0)),
          rb: liveRB,
          bonus:
            derived.bonus +
            (livePB - (Number(employee.allocatedPBAmount) || 0)) +
            (liveRB - (Number(employee.newRB) || 0)),
          hike:
            draft.baseStr !== undefined
              ? liveBase - baseNow
              : Number(employee.hikeAmount) || 0,
          tpb:
            draft.tpbStr !== undefined
              ? draftNum(draft.tpbStr)
              : Number(employee.targetPBNextYear) || 0,
        }
      : null;

  /* ---- PB / RB "to be paid" floors + payment month ------------------- */
  const payFloors = useMemo(() => {
    if (!employee) return null;
    const pbFloor = exceptionalMode || hid("pbToBePaid") ? 0 : Number(employee.pbToBePaid) || 0;
    const rbFloor = exceptionalMode || hid("rbToBePaid") ? 0 : Number(employee.rbToBePaid) || 0;
    return {
      pbFloor,
      pbMonth: hid("monthPB") ? "" : employee.monthPB || employee.pbMonth || "",
      pbTarget: exceptionalMode || hid("targetPBAllocatedForMay")
        ? 0
        : Number(employee.targetPBAllocatedForMay) || 0,
      rbFloor,
      rbMonth: hid("monthRB") ? "" : employee.monthRB || employee.rbMonth || "",
      pbDiff: (Number(proposedPB) || 0) - pbFloor,
      rbDiff: (Number(proposedRB) || 0) - rbFloor,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee, access, exceptionalMode]);

  /* ---- Total CTC with Rewards vs last cycle's CTC (moves while typing) */
  const ctcCompare = useMemo(() => {
    if (!employee || !derived) return null;
    const lastCycle = normalPrior[0];
    const lastCtc = lastCycle
      ? lastCycle.newBasePay +
        lastCycle.performanceBonus +
        lastCycle.retentionBonus
      : 0;
    const pct = lastCtc ? ((liveCtc - lastCtc) / lastCtc) * 100 : 0;
    // Current column: the last cycle's CTC, or (no earlier cycle) the sheet's current base pay.
    const currentCtc =
      lastCtc || Number(calcEmployee?.currentAnnualBasePay) || 0;
    return { lastCtc, currentCtc, pct };
  }, [employee, derived, normalPrior, liveCtc, calcEmployee]);

  const handleSearch = (value) => {
    setSearch(value);
    const q = value.trim().toLowerCase();
    if (!q) return;
    const found = rows.findIndex(
      (row) =>
        (!hid("name") &&
          String(row.name || "")
            .toLowerCase()
            .startsWith(q)) ||
        String(row.empId || "").toLowerCase() === q,
    );
    if (found > -1) setIndex(found);
  };

  // Second safeguard behind the locked inputs: a field this login may not edit is
  // never sent to the store (the store and the server check it again).
  const refuseLocked = (keys) => {
    const bad = keys.filter((key) => !canEditF(key));
    if (!bad.length) return false;
    setBlockedMsg(
      `${bad.map((key) => EDIT_FIELD_LABEL[key] || key).join(", ")} cannot be changed with your access. Not saved.`,
    );
    return true;
  };
  const saveExceptionalBonus = (record) => {
    if (!exceptionalMode || !employee || typeof onExceptionalSave !== "function") return;
    Promise.resolve(onExceptionalSave("BONUS", { emp_id: employee.empId, ...record }))
      .catch((error) => console.error("[Exceptional detail] Bonus save failed:", error));
  };
  const exceptionalAggregateRecord = (overrides = {}) => {
    const pbNew = Number(overrides.pb_new_amount ?? exceptionalPBSummary?.newAmount) || 0;
    const rbNew = Number(overrides.rb_new_amount ?? exceptionalRBSummary?.newAmount) || 0;
    const pbCommitted = Number(exceptionalPBSummary?.committed) || 0;
    const rbCommitted = Number(exceptionalRBSummary?.committed) || 0;
    const pbAnnual = Number(exceptionalPBSummary?.annual) || 0;
    const rbAnnual = Number(exceptionalRBSummary?.annual) || 0;
    const pbPaid = Number(exceptionalPBSummary?.paid) || 0;
    const rbPaid = Number(exceptionalRBSummary?.paid) || 0;
    const pbDue = Number(exceptionalPBSummary?.due) || 0;
    const rbDue = Number(exceptionalRBSummary?.due) || 0;
    const pbDelta = Math.max(0, pbPaid + pbNew - (pbCommitted + pbAnnual));
    const rbDelta = Math.max(0, rbPaid + rbNew - (rbCommitted + rbAnnual));
    const hike = Number(overrides.hike_amount ?? exceptionalAppraisalRecord.hike_amount) || 0;
    const record = {
      emp_id: employee.empId, record_type: "CONSOLIDATED", bonus_type: "PB/RB", source: "Exceptional request",
      pb_new_amount: pbNew, pb_delta: pbDelta,
      rb_new_amount: rbNew, rb_delta: rbDelta,
      total_to_be_paid_this_fy: pbCommitted + rbCommitted,
      total_paid_amount: pbPaid + rbPaid,
      total_new_bonus: pbNew + rbNew,
      total_bonus_delta: pbDelta + rbDelta,
      hike_amount: hike,
      budget_delta: hike + pbDelta + rbDelta,
    };
    if (exceptionalPBSummary?.hasCommittedSource) record.pb_committed_this_fy = pbCommitted;
    if (exceptionalPBSummary?.hasAnnualSource) record.pb_annual_amount = pbAnnual;
    if (exceptionalPBSummary?.hasPaidSource) record.pb_paid_amount = pbPaid;
    if (exceptionalPBSummary?.hasDueSource) record.pb_due_amount = pbDue;
    if (exceptionalRBSummary?.hasCommittedSource) record.rb_committed_this_fy = rbCommitted;
    if (exceptionalRBSummary?.hasAnnualSource) record.rb_annual_amount = rbAnnual;
    if (exceptionalRBSummary?.hasPaidSource) record.rb_paid_amount = rbPaid;
    if (exceptionalRBSummary?.hasDueSource) record.rb_due_amount = rbDue;
    return record;
  };
  const saveExceptionalAggregate = (overrides = {}, monthOverrides = {}) => {
    const records = [];
    const split = (amount, count) => {
      const cents = Math.round((Number(amount) || 0) * 100);
      const base = Math.floor(cents / Math.max(1, count));
      const remainder = cents - base * Math.max(1, count);
      return Array.from({ length: Math.max(1, count) }, (_, index) =>
        (base + (index === Math.max(1, count) - 1 ? remainder : 0)) / 100
      );
    };
    const appendSchedule = (kind, summary, amount) => {
      const existing = summary?.requestRecords || [];
      const count = Math.max(1, existing.length);
      const shares = split(amount, count);
      if (existing.length) {
        existing.forEach((record, index) => records.push({
          emp_id: employee.empId, record_type: kind, bonus_type: kind,
          source: record.source || "Exceptional request",
          installment_no: Number(record.installment_no || index + 1),
          payment_month: index === 0 && monthOverrides[kind] !== undefined ? monthOverrides[kind] : record.payment_month || "",
          installment_amount: shares[index], new_request_amount: shares[index],
          payment_status: record.payment_status || "Pending",
          retention_period_months: kind === "RB"
            ? Number(overrides.rb_retention_period_months ?? record.retention_period_months ?? summary?.retention) || 0
            : 0,
          repay_if_leaves: kind === "RB"
            ? (overrides.rb_repay_if_leaves !== undefined
                ? Boolean(overrides.rb_repay_if_leaves)
                : record.repay_if_leaves === true || String(record.repay_if_leaves).toLowerCase() === "true" || Boolean(summary?.repay))
            : false,
        }));
      } else if (amount > 0) {
        const defaultMonth = summary?.annualRecords?.find((record) =>
          !["paid", "completed", "settled"].includes(String(record.payment_status || "").toLowerCase()) && record.payment_month
        )?.payment_month || baseEmployee?.[kind === "PB" ? "monthPB" : "monthRB"] || "";
        records.push({
          emp_id: employee.empId, record_type: kind, bonus_type: kind, source: "Exceptional request",
          installment_no: 1, payment_month: monthOverrides[kind] ?? defaultMonth,
          installment_amount: amount, new_request_amount: amount, payment_status: "Pending",
          retention_period_months: kind === "RB"
            ? Number(overrides.rb_retention_period_months ?? summary?.retention) || 0
            : 0,
          repay_if_leaves: kind === "RB"
            ? (overrides.rb_repay_if_leaves !== undefined ? Boolean(overrides.rb_repay_if_leaves) : Boolean(summary?.repay))
            : false,
        });
      }
    };
    if (overrides.pb_new_amount !== undefined) appendSchedule("PB", exceptionalPBSummary, Number(overrides.pb_new_amount) || 0);
    if (overrides.rb_new_amount !== undefined) appendSchedule("RB", exceptionalRBSummary, Number(overrides.rb_new_amount) || 0);
    records.push(exceptionalAggregateRecord(overrides));
    saveExceptionalBonus({ records });
  };
  const saveExceptionalMonth = (kind, month, amount) => {
    const field = kind === "PB" ? "pb_new_amount" : "rb_new_amount";
    saveExceptionalAggregate({ [field]: Number(amount) || 0 }, { [kind]: month });
  };
  const saveExceptionalRepay = (months) => {
    saveExceptionalAggregate({
      rb_new_amount: Number(liveRB) || 0,
      rb_retention_period_months: Number(months) || 0,
      rb_repay_if_leaves: Number(months) > 0,
    });
  };
  const commit = (field, value) => {
    const current = isBlank(employee[field]) ? "" : String(employee[field]);
    if (current === (isBlank(value) ? "" : String(value))) return;
    if (refuseLocked([field])) return;
    if (blockedMsg) setBlockedMsg("");
    if (exceptionalMode) {
      if (field === "allocatedPBAmount" || field === "newRB") {
        const bonusField = field === "allocatedPBAmount" ? "pb_new_amount" : "rb_new_amount";
        saveExceptionalAggregate({ [bonusField]: Number(value) || 0 });
        return;
      }
      const fieldMap = {
        hikeAmount: "hike_amount", hikePct: "hike_percentage",
        newBaseSalary: "new_base_salary", targetPBNextYear: "target_pb_next_year", newTitle: "new_title",
      };
      if (fieldMap[field]) {
        Promise.resolve(onExceptionalSave?.("APPRAISAL", { emp_id: employee.empId, [fieldMap[field]]: value }))
          .catch((error) => console.error("[Exceptional detail] Appraisal save failed:", error));
      }
      if (field === "hikeAmount") saveExceptionalAggregate({ hike_amount: Number(value) || 0 });
      return;
    }
    updateCell(employee.id, field, value, "Detail screen edit");
  };
  const commitLinked = async (fields) => {
    if (refuseLocked(Object.keys(fields))) return;
    if (blockedMsg) setBlockedMsg("");
    if (exceptionalMode) {
      const appraisalFields = {};
      const bonusFields = {};
      const fieldMap = {
        hikeAmount: "hike_amount", hikePct: "hike_percentage",
        targetPBNextYear: "target_pb_next_year", newTitle: "new_title",
      };
      Object.entries(fields).forEach(([key, value]) => {
        if (fieldMap[key]) appraisalFields[fieldMap[key]] = value;
        if (key === "allocatedPBAmount") bonusFields.pb_new_amount = Number(value) || 0;
        if (key === "newRB") bonusFields.rb_new_amount = Number(value) || 0;
      });
      if (fields.hikeAmount !== undefined && fields.hikeAmount !== null) {
        appraisalFields.new_base_salary = (Number(baseNow) || 0) + (Number(fields.hikeAmount) || 0);
      }
      try {
        if (Object.keys(appraisalFields).length) {
          await onExceptionalSave?.("APPRAISAL", { emp_id: employee.empId, ...appraisalFields });
        }
        if (Object.keys(bonusFields).length || appraisalFields.hike_amount !== undefined) {
          await saveExceptionalAggregate({
            ...bonusFields,
            ...(appraisalFields.hike_amount !== undefined ? { hike_amount: appraisalFields.hike_amount } : {}),
          });
        }
      } catch (error) {
        console.error("[Exceptional detail] Save failed:", error);
      }
      return;
    }
    updateLinkedCells(employee.id, fields, "Detail screen edit");
  };

  const handleNewBasePayChange = (raw) => {
    const value = parseAmount(raw);
    // Left empty: nothing is saved (the hike columns need a number) and the
    // value goes back to the stored one - same rule as the grid.
    if (value === "") {
      setHikeErr(HIKE_EMPTY_MSG);
      return;
    }
    if (value === derived.newBase) return;
    const hike = value - baseNow;
    const pct = hikePctFromAmount(baseNow, hike);
    commitLinked({ hikeAmount: hike, hikePct: pct });
  };

  /* Hike Amount and Hike% are linked inputs. Editing either one
     recalculates the other off currentAnnualBasePay. */
  const handleHikeAmountChange = (raw) => {
    const hike = parseAmount(raw);
    if (hike === "") {
      setHikeErr(HIKE_EMPTY_MSG);
      return;
    }
    const base = baseNow;
    if (base && (Number(hike) / base) * 100 > 100) {
      setHikeErr(HIKE_MAX_MSG + " Not saved.");
      return;
    }
    setHikeErr("");
    const pct = hikePctFromAmount(base, hike);
    commitLinked({ hikeAmount: hike, hikePct: pct });
  };
  const handleHikePctChange = (raw) => {
    const pctRaw = parseAmount(raw);
    if (pctRaw === "") {
      setHikeErr(HIKE_EMPTY_MSG);
      return;
    }
    if (Number(pctRaw) > 100) {
      setHikeErr(HIKE_MAX_MSG + " Not saved.");
      return;
    }
    setHikeErr("");
    const base = baseNow;
    const pct = roundPct(Number(pctRaw));
    const hike = hikeAmountFromPct(base, pct);
    commitLinked({ hikeAmount: hike, hikePct: pct });
  };

  /* Live linking while typing (display only) */
  const HIKE_DRAFT_KEYS = ["baseStr", "hikeStr", "pctStr"];
  const liveHikeAmount = (raw) => {
    const hike = draftNum(raw);
    const pct = baseNow ? (hike / baseNow) * 100 : 0;
    setHikeErr(pct > 100 ? HIKE_MAX_MSG : "");
    setDraft({
      hikeStr: raw,
      pctStr: pct.toFixed(2),
      baseStr: fmt(baseNow + hike),
    });
  };
  const liveHikePct = (raw) => {
    const pct = draftNum(raw);
    setHikeErr(pct > 100 ? HIKE_MAX_MSG : "");
    const hike = hikeAmountFromPct(baseNow, roundPct(pct));
    setDraft({ pctStr: raw, hikeStr: fmt(hike), baseStr: fmt(baseNow + hike) });
  };
  const liveNewBasePay = (raw) => {
    const hike = draftNum(raw) - baseNow;
    const pct = baseNow ? (hike / baseNow) * 100 : 0;
    setDraft({ baseStr: raw, hikeStr: fmt(hike), pctStr: pct.toFixed(2) });
  };

  const handleNewTitleChange = (value) => {
    const changed = value !== employee.designation;
    // Same rule as the grid: promotion "No" clears New Title.
    commitLinked(
      changed
        ? { newTitle: value, eligibleForPromotion: "Yes" }
        : { eligibleForPromotion: "No", newTitle: null },
    );
  };

  const scopeLabel = isHR
    ? "All employees"
    : isScopedToTeam
      ? `${currentUser.name}'s team`
      : "No assigned team";

  const handleViewBudget = useCallback(() => {
    if (typeof onViewBudget === "function") onViewBudget();
    else {
      // Same in-app navigation the top menu uses (no page reload).
      window.history.pushState({}, "", BUDGET_PATH);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [onViewBudget]);
  const panelLive = useMemo(
    () => ({ pb: livePB, rb: liveRB }),
    [livePB, liveRB],
  );
  const panelBudget = useMemo(
    () => ({ allocated: budgetAllocated, used: budgetConsumed }),
    [budgetAllocated, budgetConsumed],
  );
  const closePanel = useCallback(() => setCardOpen(false), []);

  // Change the selected employee immediately. Blur commits the field being
  // left in the same click; supplementary history is loaded by the employee
  // effect after the next employee has rendered.
  const goTo = (next) => {
    const nextIndex = Math.max(0, Math.min(rows.length - 1, next));
    setIndex(nextIndex);
    setSearch("");

    const activeElement = document.activeElement;
    if (activeElement && typeof activeElement.blur === "function") {
      activeElement.blur();
    }
  };
  const safeIndex = Math.min(index, Math.max(rows.length - 1, 0));

  const cols = [
    "minmax(0,2.25fr)",
    cardOpen && `minmax(${PANEL_MIN_W}px, ${panelWidth}px)`,
    !cardOpen && "30px",
  ]
    .filter(Boolean)
    .join(" ");

  // Title options: always include the current designation.
  const titleOptions = useMemo(() => {
    const list = Array.isArray(NEW_TITLES) ? [...NEW_TITLES] : [];
    const names = list.map((t) =>
      typeof t === "string" ? t : (t?.value ?? t?.label),
    );
    if (employee?.designation && !names.includes(employee.designation)) {
      list.unshift(employee.designation);
    }
    return list;
  }, [employee?.designation]);

  const targetPBCurrent =
    employee?.currentTargetPB ??
    baselineRef.current[employee?.id]?.targetPBNextYear;

  return (
    <div
      className={"ds-root" + (exceptionalMode ? " ds-exceptional" : "")}
      style={{
        fontFamily: FONT,
        background: "#F4F7F7",
        color: "#1F2F3D",
        fontSize: "13px",
      }}
    >
      <style>{DS_CSS}</style>

      {/* ============ SCREEN 1 - fits one viewport, no scrolling ============ */}
      <div className="ds-screen">
        <div
          className="flex flex-col gap-2"
          style={{ padding: "0 12px 0", minWidth: 0 }}
        >
          {/* Notice (half width) + budget summary bar beside it */}
          <div className="flex items-stretch gap-2">
            {/* Always shown: notices scroll here, or "No new notices". */}
            <div className="w-[calc(50%-4px)] min-w-0">
              <BudgetBanner
                notices={liveNotices}
                onGotIt={dismissLiveNotices}
                onViewBudget={handleViewBudget}
              />
            </div>
            <BudgetStatsBar
              className="ml-auto w-[calc(50%-4px)]"
              allocated={budgetAllocated}
              consumed={budgetConsumed}
              targetPB={budgetTargetPB}
              isEstimate={budgetIsEstimate}
              allocatedRef={allocatedRef}
            />
          </div>
        </div>

        {!employee ? (
          <div className="p-6 text-sm text-slate-500">
            No employees are visible for this login.
          </div>
        ) : (
          <div className="ds-main" ref={mainRef} style={{ "--ds-cols": cols }}>
            {/* LEFT - Compensation input */}
            <section
              className="ds-card ds-left"
              aria-label="Compensation input"
            >
              <div
                className="flex shrink-0 items-center justify-between gap-2 border-b px-2.5 py-1"
                style={{ borderColor: NAVY, background: NAVY }}
              >
                <div
                  className="min-w-0 flex-1 text-[13.5px] leading-snug"
                  style={{ color: "#fff" }}
                >
                  <div className="truncate">
                    {!hid("name") && (
                      <>
                        <b
                          className="text-[14px]"
                          style={{ color: "#fff", letterSpacing: "-.01em" }}
                        >
                          {employee.name}
                        </b>{" "}
                        ·{" "}
                      </>
                    )}
                    <span className="font-bold" style={{ color: "#7CE0C3" }}>
                      {employee.empId ?? "—"}
                    </span>
                    {hid("designation")
                      ? ""
                      : ` · ${dash(employee.designation)}`}
                    {employee.band ? ` · ${employee.band}` : ""}
                  </div>
                  <div className="truncate" style={{ color: "#BCCCDC" }}>
                    {[
                      hid("totalExperience")
                        ? null
                        : yrs(employee.totalExperience),
                      hid("wissenExperience")
                        ? null
                        : `${yrs(employee.wissenExperience)} here`,
                      hid("reportingManager")
                        ? null
                        : `Reports to ${dash(employee.reportingManager)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => handleSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      // Move the cursor to the first editable cell of the
                      // (now selected) employee once the panel has rendered.
                      setTimeout(() => {
                        const box = boxRef.current;
                        if (!box) return;
                        const first = box.querySelector(
                          "input:not([disabled]):not([readonly]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]):not([readonly])",
                        );
                        if (first) {
                          first.focus();
                          if (
                            typeof first.select === "function" &&
                            first.tagName !== "SELECT"
                          )
                            first.select();
                        }
                      }, 60);
                    }}
                    placeholder="Search name or ID"
                    aria-label="Search your team"
                    title="Search your team by name or employee ID"
                    className="h-[30px] w-[210px] rounded-md border px-2.5 text-[13px] outline-none focus:border-[#7CE0C3]"
                    style={{
                      borderColor: "rgba(255,255,255,.35)",
                      background: "rgba(255,255,255,.95)",
                      color: INK,
                    }}
                  />
                  <NotesButton employee={employee} />
                </div>
              </div>

              {(blockedMsg || !detailEditable) && (
                <div
                  role={blockedMsg ? "alert" : "status"}
                  className="shrink-0 px-3 py-1.5 text-[13px] font-semibold"
                  style={{
                    background: blockedMsg ? "#FDECEA" : SOFT,
                    color: blockedMsg ? RED : MUTED,
                    borderBottom: `1px solid ${LINE}`,
                  }}
                >
                  {blockedMsg ||
                    "View only: you can see this screen but not change anything on it."}
                </div>
              )}

              {/* Table area: takes all leftover height; content is scaled to fit it */}
              <div
                className="ds-panel-scroll"
                ref={boxRef}
                style={{
                  overflow:
                    exceptionalMode || scrolls || scale <= FIT_MIN + 0.001
                      ? "auto"
                      : "hidden",
                }}
              >
                <div
                  className="ds-fit"
                  ref={fitRef}
                  style={{
                    transform: exceptionalMode ? "none" : `scale(${scale})`,
                    width: exceptionalMode ? "100%" : `${100 / scale}%`,
                  }}
                >
                  {(() => {
                    const last = normalPrior[0];
                    // Exception cycles NEWER than the current (last normal)
                    // cycle, oldest first: each gets its own column between
                    // Current and Proposed. Older exceptions (before the last
                    // normal cycle) are already baked into it: no column.
                    const lastAt = last
                      ? priorCycles.indexOf(last)
                      : priorCycles.length;
                    const excRecs = priorCycles
                      .slice(0, lastAt)
                      .filter(isExceptionRecord)
                      .reverse();
                    const excVal = (v) => fmt(v); // preserve numeric zero as 0, not a missing-value dash
                    const excEach = (render) =>
                      excRecs.map((rec, i) => (
                        <Fragment key={`${rec.cycleName}-${i}`}>
                          {render(rec)}
                        </Fragment>
                      ));
                    const dashPrev = (v) => fmt(v); // no earlier-cycle value = 0, never a dash
                    const lastHikePct =
                      last && last.basePay
                        ? ((last.hikeAmount / last.basePay) * 100).toFixed(1)
                        : null;
                    // "Current" cell of Target PB for Next Year = the Target PB allocated
                    // (sheet: Target PB Allocated for May).
                    const prevTPB = hid("targetPBAllocatedForMay")
                      ? 0
                      : Number(employee.targetPBAllocatedForMay) || 0;
                    const vsLast = (live, prev) => (last ? live - prev : null);
                    // Red floor alert (value is still accepted): this year's PB / RB
                    // below the "PB / RB to be Paid" amount. Same as the Appraisal
                    // Sheet: the limit AND the figure in the message are the
                    // "to be Paid" amount, never last year's PB / RB.
                    const pbLimit = payFloors.pbFloor;
                    const rbLimit = payFloors.rbFloor;
                    const pbLow = livePB < pbLimit;
                    const rbLow = liveRB < rbLimit;
                    const pbLowMsg = `PB to be Paid (${fmt(pbLimit)})`;
                    const rbLowMsg = `RB to be Paid (${fmt(rbLimit)})`;
                    // "to be Paid" / target notes: only the figures this login may see.
                    const pbNote = exceptionalMode
                      ? (payFloors.pbMonth ? `Scheduled for ${payFloors.pbMonth}` : "Select a payment month")
                      : [
                          hid("pbToBePaid")
                            ? null
                            : `PB to be Paid ${fmt(payFloors.pbFloor)}${payFloors.pbMonth ? ` · ${payFloors.pbMonth}` : ""}`,
                          hid("targetPBAllocatedForMay")
                            ? null
                            : `Target PB set ${fmt(payFloors.pbTarget)}`,
                        ].filter(Boolean).join(" · ");
                    const rbNote = exceptionalMode
                      ? (payFloors.rbMonth ? `Scheduled for ${payFloors.rbMonth}` : "Select a payment month")
                      : hid("rbToBePaid")
                        ? ""
                        : `RB to be Paid ${fmt(payFloors.rbFloor)}${payFloors.rbMonth ? ` · ${payFloors.rbMonth}` : ""}`;
                    const naBox = (
                      <div
                        style={{
                          border: "1px dashed #AEBBC9",
                          background: "#D3DBE4",
                          color: "#1F2937",
                          borderRadius: 4,
                          padding: "4px 8px",
                          fontSize: 12.5,
                        }}
                      >
                        n/a this cycle
                      </div>
                    );
                    const lab = { ...subNote, textAlign: "center" };
                    return (
                      <div
                        className="grid text-[12.5px]"
                        style={{
                          gridTemplateColumns: fieldCols(excRecs.length),
                        }}
                      >
                        <FieldHead>Description</FieldHead>
                        <FieldHead>Current</FieldHead>
                        {excRecs.map((rec, i) => (
                          <FieldHead key={`h-${rec.cycleName}-${i}`} exc>
                            {rec.cycleName}
                          </FieldHead>
                        ))}
                        <FieldHead>Proposed</FieldHead>
                        <FieldHead right>Diff</FieldHead>

                        {/* New Base Pay + hike inputs */}
                        {!(
                          hid("hikeAmount") &&
                          hid("hikePct") &&
                          hid("newBaseSalary")
                        ) && (
                          <FieldRow
                            label="Base Pay"
                            hidePrev={hid("newBaseSalary")}
                            exc={excEach((rec) => (
                              <>
                                <div style={{ width: "100%" }}>
                                  <ReadOnlyInput value={fmt(rec.newBasePay)} />
                                </div>
                                <span style={subNote}>
                                  Exceptional {rec.hikeAmount >= 0 ? "+" : "−"}
                                  {fmt(Math.abs(rec.hikeAmount))}
                                </span>
                              </>
                            ))}
                            prev={
                              <>
                                <div style={{ width: "100%" }}>
                                  <ReadOnlyInput
                                    value={fmt(
                                      last
                                        ? last.newBasePay
                                        : calcEmployee?.currentAnnualBasePay,
                                    )}
                                  />
                                </div>
                                {last && (
                                  <span style={subNote}>
                                    Cycle hike {fmt(last.hikeAmount)}
                                    {lastHikePct !== null
                                      ? ` · ${lastHikePct}%`
                                      : ""}
                                  </span>
                                )}
                              </>
                            }
                          >
                            <div
                              className="flex items-start gap-2"
                              key={`${employee.id}-hike`}
                            >
                              {!hid("newBaseSalary") && (
                                <div style={{ width: "36%", minWidth: 100 }}>
                                  <ReadOnlyInput
                                    key={`${employee.id}-newBase`}
                                    value={
                                      draft.baseStr ?? fmt(derived.newBase)
                                    }
                                    bold
                                  />
                                </div>
                              )}
                              {!hid("hikeAmount") && (
                                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <EditInput
                                    value={
                                      draft.hikeStr ?? fmt(employee.hikeAmount)
                                    }
                                    onLive={liveHikeAmount}
                                    onCommit={(v) => {
                                      handleHikeAmountChange(v);
                                      clearDraft(HIKE_DRAFT_KEYS);
                                    }}
                                    edited={isEdited("hikeAmount")}
                                    invalid={!!hikeErr}
                                    locked={!hikeEditable}
                                  />
                                  <span style={lab}>Hike Amount</span>
                                </div>
                              )}
                              {!hid("hikePct") && (
                                <div className="flex w-[30%] min-w-[64px] flex-col gap-0.5">
                                  <EditInput
                                    value={
                                      draft.pctStr ??
                                      (exceptionBase !== null && baseNow
                                        ? (
                                            ((Number(employee.hikeAmount) ||
                                              0) /
                                              baseNow) *
                                            100
                                          ).toFixed(2)
                                        : (
                                            Number(employee.hikePct) || 0
                                          ).toFixed(2))
                                    }
                                    onLive={liveHikePct}
                                    onCommit={(v) => {
                                      handleHikePctChange(v);
                                      clearDraft(HIKE_DRAFT_KEYS);
                                    }}
                                    edited={isEdited("hikeAmount")}
                                    invalid={!!hikeErr}
                                    locked={!hikeEditable}
                                  />
                                  <span style={lab}>Hike%</span>
                                </div>
                              )}
                            </div>
                            {hikeErr && (
                              <span
                                role="alert"
                                style={{
                                  ...subNote,
                                  color: RED,
                                  fontWeight: 700,
                                }}
                              >
                                {hikeErr}
                              </span>
                            )}
                          </FieldRow>
                        )}

                        {/* Joining Bonus */}
                        <FieldRow
                          label="Joining Bonus"
                          exc={excEach((rec) => (
                            <ReadOnlyInput value={excVal(rec.joiningBonus)} />
                          ))}
                          prev={
                            <ReadOnlyInput
                              value={dashPrev(last?.joiningBonus)}
                            />
                          }
                        >
                          {naBox}
                        </FieldRow>

                        {/* Exceptional: PB / RB rows laid out like the reference */}
                        {exceptionalMode && !hid("allocatedPBAmount") && (
                          <FieldRow
                            label="Performance Bonus (PB) / Instalment"
                            exc={excEach((rec) => (
                              <ReadOnlyInput value={excVal(rec.performanceBonus)} />
                            ))}
                            prev={<ExceptionalBonusCurrent summary={exceptionalPBSummary} />}
                            diff={<ExceptionalBonusDiff summary={exceptionalPBSummary} />}
                          >
                            <ExceptionalBonusProposed
                              kind="PB"
                              summary={exceptionalPBSummary}
                              newAmount={Number(livePB) || 0}
                              month={employee.monthPB || ""}
                              canEdit={canEditF("allocatedPBAmount")}
                              onMonth={(value) => saveExceptionalMonth("PB", value, livePB)}
                              newInput={
                                <EditInput
                                  key={`${employee.id}-allocatedPBAmount-${payReset.pb}`}
                                  defaultValue={fmt(proposedPB ?? 0)}
                                  edited={isEdited("allocatedPBAmount")}
                                  locked={!canEditF("allocatedPBAmount")}
                                  invalid={pbLow}
                                  onLive={(v) => setDraft({ pbStr: v })}
                                  onCommit={(v) => {
                                    commit("allocatedPBAmount", Number(String(v).replace(/[^0-9.]/g, "")) || 0);
                                    clearDraft(["pbStr"]);
                                  }}
                                />
                              }
                            />
                          </FieldRow>
                        )}

                        {/* Performance Bonus / Instalment */}
                        {!exceptionalMode && !hid("allocatedPBAmount") && (
                          <FieldRow
                            label="Performance Bonus (PB) / Instalment"
                            exc={excEach((rec) => (
                              <ReadOnlyInput
                                value={excVal(rec.performanceBonus)}
                              />
                            ))}
                            prev={
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "minmax(0,1fr) 70px",
                                  gap: 6,
                                }}
                              >
                                <ReadOnlyInput
                                  value={dashPrev(last?.performanceBonus)}
                                />
                                <ReadOnlyInput
                                  value={payFloors.pbMonth || "—"}
                                />
                              </div>
                            }
                            diff={
                              <DiffValue
                                value={vsLast(
                                  livePB,
                                  last?.performanceBonus || 0,
                                )}
                                caption="vs last year"
                              />
                            }
                          >
                            <div className="flex items-center gap-1.5">
                              <EditInput
                                key={`${employee.id}-allocatedPBAmount-${payReset.pb}`}
                                className="flex-1"
                                defaultValue={fmt(proposedPB ?? 0)}
                                edited={isEdited("allocatedPBAmount")}
                                locked={!canEditF("allocatedPBAmount")}
                                invalid={pbLow}
                                onLive={(v) => {
                                  setDraft({ pbStr: v });
                                  if (payErr.pb)
                                    setPayErr((e) => ({ ...e, pb: "" }));
                                }}
                                onCommit={(v) => {
                                  // Same as the Appraisal Sheet: a value below
                                  // "PB to be Paid" is flagged (red) but kept.
                                  const n = parseAmount(v);
                                  setPayErr((e) => ({ ...e, pb: "" }));
                                  if (
                                    !((Number(n) || 0) > 0) &&
                                    !isBlank(employee.pbInstallment) &&
                                    canEditF("pbInstallment")
                                  ) {
                                    // PB 0 / cleared: Instalment resets to empty.
                                    commitLinked({
                                      allocatedPBAmount: n,
                                      pbInstallment: "",
                                    });
                                  } else {
                                    commit("allocatedPBAmount", n);
                                  }
                                  clearDraft(["pbStr"]);
                                }}
                              />
                              {exceptionalMode ? (
                                <select
                                  value={employee.monthPB || ""}
                                  disabled={!canEditF("allocatedPBAmount")}
                                  onChange={(e) => saveExceptionalMonth("PB", e.target.value, livePB)}
                                  className="h-[30px] w-[76px] shrink-0 rounded border px-1 text-[11px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
                                >
                                  <option value="">Month</option>
                                  {["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"].map((month) => <option key={month} value={month}>{month}</option>)}
                                </select>
                              ) : !hid("pbInstallment") && (
                                <select
                                  key={`${employee.id}-pbInstallment`}
                                  title={
                                    canEditF("pbInstallment")
                                      ? undefined
                                      : LOCKED_TITLE
                                  }
                                  disabled={
                                    !canEditF("pbInstallment") ||
                                    !(
                                      (Number(employee.allocatedPBAmount) ||
                                        0) > 0
                                    )
                                  }
                                  value={
                                    !(
                                      (Number(employee.allocatedPBAmount) ||
                                        0) > 0
                                    )
                                      ? ""
                                      : isBlank(employee.pbInstallment)
                                        ? defaultInstallment(employee)
                                        : String(employee.pbInstallment)
                                  }
                                  onChange={(e) =>
                                    commit("pbInstallment", e.target.value)
                                  }
                                  className="h-[30px] w-[64px] shrink-0 rounded border px-1 text-[12px] outline-none focus:border-[#0B7A75] disabled:cursor-not-allowed disabled:opacity-60"
                                  style={
                                    canEditF("pbInstallment")
                                      ? fieldStyle(isEdited("pbInstallment"))
                                      : lockedStyle
                                  }
                                >
                                  <option value="">—</option>
                                  {INSTALLMENT_OPTIONS.map((o) => (
                                    <option key={o}>{o}</option>
                                  ))}
                                </select>
                              )}
                            </div>
                            {exceptionalMode && (
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">PB Paid So Far</div>
                                  <div className="text-xs font-semibold tabular-nums text-slate-800">{fmt(exceptionalPBSummary?.paid || 0)}</div>
                                </div>
                                <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">PB Instalments</div>
                                  <ScheduleList records={[...(exceptionalPBSummary?.committedRecords || []), ...(exceptionalPBSummary?.annualRecords || [])]} empty="No prior PB instalments" />
                                </div>
                                {!!exceptionalPBSummary?.requestRecords?.length && (
                                  <div className="rounded border border-slate-200 bg-white px-2 py-1.5 sm:col-span-2">
                                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">New PB Schedule</div>
                                    <ScheduleList records={exceptionalPBSummary.requestRecords} empty="No new PB instalments" />
                                  </div>
                                )}
                              </div>
                            )}
                            <span
                              role={payErr.pb || pbLow ? "alert" : undefined}
                              style={{
                                ...subNote,
                                color: payErr.pb || pbLow ? RED : MUTED,
                                fontWeight: payErr.pb || pbLow ? 700 : 400,
                              }}
                            >
                              {payErr.pb || (pbLow ? pbLowMsg : pbNote)}
                            </span>
                          </FieldRow>
                        )}

                        {exceptionalMode && !hid("newRB") && (
                          <FieldRow
                            label="Retention Bonus (RB)"
                            exc={excEach((rec) => (
                              <ReadOnlyInput value={excVal(rec.retentionBonus)} />
                            ))}
                            prev={<ExceptionalBonusCurrent summary={exceptionalRBSummary} />}
                            diff={<ExceptionalBonusDiff summary={exceptionalRBSummary} />}
                          >
                            <ExceptionalBonusProposed
                              kind="RB"
                              summary={exceptionalRBSummary}
                              newAmount={Number(liveRB) || 0}
                              month={employee.monthRB || ""}
                              canEdit={canEditF("newRB")}
                              onMonth={(value) => saveExceptionalMonth("RB", value, liveRB)}
                              repayMonths={Number(employee.retentionPeriodMonths) || 0}
                              onRepay={(months) => saveExceptionalRepay(months)}
                              newInput={
                                <EditInput
                                  key={`${employee.id}-newRB-${payReset.rb}`}
                                  defaultValue={fmt(proposedRB ?? 0)}
                                  edited={isEdited("newRB")}
                                  locked={!canEditF("newRB")}
                                  invalid={rbLow}
                                  onLive={(v) => setDraft({ rbStr: v })}
                                  onCommit={(v) => {
                                    commit("newRB", Number(String(v).replace(/[^0-9.]/g, "")) || 0);
                                    clearDraft(["rbStr"]);
                                  }}
                                />
                              }
                            />
                          </FieldRow>
                        )}

                        {/* Retention Bonus */}
                        {!exceptionalMode && !hid("newRB") && (
                          <FieldRow
                            label="Retention Bonus (RB)"
                            exc={excEach((rec) => (
                              <ReadOnlyInput
                                value={excVal(rec.retentionBonus)}
                              />
                            ))}
                            prev={
                              <ReadOnlyInput
                                value={dashPrev(last?.retentionBonus)}
                              />
                            }
                            diff={
                              <DiffValue
                                value={vsLast(
                                  liveRB,
                                  last?.retentionBonus || 0,
                                )}
                                caption="vs last year"
                              />
                            }
                          >
                            {exceptionalMode ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <EditInput
                                  key={`${employee.id}-newRB-${payReset.rb}`}
                                  defaultValue={fmt(proposedRB ?? 0)}
                                  edited={isEdited("newRB")}
                                  locked={!canEditF("newRB")}
                                  invalid={rbLow}
                                  className="min-w-0 flex-1"
                                  onLive={(v) => {
                                    setDraft({ rbStr: v });
                                    if (payErr.rb) setPayErr((e) => ({ ...e, rb: "" }));
                                  }}
                                  onCommit={(v) => {
                                    const n = Number(String(v).replace(/[^0-9.]/g, "")) || 0;
                                    setPayErr((e) => ({ ...e, rb: "" }));
                                    commit("newRB", n);
                                    clearDraft(["rbStr"]);
                                  }}
                                />
                                <select
                                  value={employee.monthRB || ""}
                                  disabled={!canEditF("newRB")}
                                  onChange={(e) => saveExceptionalMonth("RB", e.target.value, liveRB)}
                                  aria-label="RB payment month"
                                  className="h-[30px] w-[76px] shrink-0 rounded border px-1 text-[11px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
                                >
                                  <option value="">Month</option>
                                  {["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"].map((month) => <option key={month} value={month}>{month}</option>)}
                                </select>
                                <select
                                  value={Number(employee.retentionPeriodMonths) || 0}
                                  disabled={!canEditF("newRB")}
                                  onChange={(e) => saveExceptionalRepay(Number(e.target.value))}
                                  aria-label="RB repayment period"
                                  title="Repay if leaves"
                                  className="h-[30px] w-[122px] shrink-0 rounded border px-1 text-[10px] outline-none focus:border-[#0B7A75] disabled:opacity-60"
                                >
                                  {[0, 6, 12, 18, 24].map((months) => (
                                    <option key={months} value={months}>{months ? "Within " + months + " months" : "No repayment"}</option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <EditInput
                                key={`${employee.id}-newRB-${payReset.rb}`}
                                defaultValue={fmt(proposedRB ?? 0)}
                                edited={isEdited("newRB")}
                                locked={!canEditF("newRB")}
                                invalid={rbLow}
                                className="w-[75%]"
                                onLive={(v) => {
                                  setDraft({ rbStr: v });
                                  if (payErr.rb) setPayErr((e) => ({ ...e, rb: "" }));
                                }}
                                onCommit={(v) => {
                                  const n = Number(String(v).replace(/[^0-9.]/g, "")) || 0;
                                  setPayErr((e) => ({ ...e, rb: "" }));
                                  commit("newRB", n);
                                  clearDraft(["rbStr"]);
                                }}
                              />
                            )}
                            {exceptionalMode && (
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">RB Paid So Far</div>
                                  <div className="text-xs font-semibold tabular-nums text-slate-800">{fmt(exceptionalRBSummary?.paid || 0)}</div>
                                </div>
                                <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">RB Instalments</div>
                                  <ScheduleList records={[...(exceptionalRBSummary?.committedRecords || []), ...(exceptionalRBSummary?.annualRecords || [])]} empty="No prior RB instalments" />
                                </div>
                                {!!exceptionalRBSummary?.requestRecords?.length && (
                                  <div className="rounded border border-slate-200 bg-white px-2 py-1.5 sm:col-span-2">
                                    <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">New RB Schedule</div>
                                    <ScheduleList records={exceptionalRBSummary.requestRecords} empty="No new RB instalments" />
                                  </div>
                                )}
                              </div>
                            )}
                            <span
                              role={payErr.rb || rbLow ? "alert" : undefined}
                              style={{
                                ...subNote,
                                color: payErr.rb || rbLow ? RED : MUTED,
                                fontWeight: payErr.rb || rbLow ? 700 : 400,
                              }}
                            >
                              {payErr.rb || (rbLow ? rbLowMsg : rbNote)}
                            </span>
                          </FieldRow>
                        )}

                        {/* Total CTC with Rewards */}
                        {!hid("totalCTCWithRewards") && (
                          <FieldRow
                            label="Total CTC with Rewards"
                            exc={excEach((rec) => (
                              <ReadOnlyInput
                                value={rec.newCTC ? inr(rec.newCTC) : "—"}
                              />
                            ))}
                            prev={
                              <ReadOnlyInput
                                value={
                                  ctcCompare.currentCtc
                                    ? inr(ctcCompare.currentCtc)
                                    : "0"
                                }
                              />
                            }
                            diff={
                              ctcCompare.lastCtc ? (
                                <DiffValue
                                  value={liveCtc - ctcCompare.lastCtc}
                                  caption={`${Math.abs(ctcCompare.pct).toFixed(1)}%`}
                                />
                              ) : null
                            }
                          >
                            <ReadOnlyInput value={inr(liveCtc)} bold />
                          </FieldRow>
                        )}

                        {/* Target PB for Next Year */}
                        {!hid("targetPBNextYear") && (
                          <FieldRow
                            label="Target PB for Next Year"
                            exc={excEach((rec) => (
                              <ReadOnlyInput value={excVal(rec.targetPB)} />
                            ))}
                            prev={<ReadOnlyInput value={fmt(prevTPB)} />}
                            diff={
                              <DiffValue
                                value={
                                  (liveHist?.tpb ??
                                    Number(employee.targetPBNextYear) ??
                                    0) - prevTPB
                                }
                                caption="vs last year"
                              />
                            }
                          >
                            <EditInput
                              key={`${employee.id}-targetPBNextYear`}
                              defaultValue={fmt(employee.targetPBNextYear ?? 0)}
                              edited={isEdited("targetPBNextYear")}
                              locked={!canEditF("targetPBNextYear")}
                              onLive={(v) => setDraft({ tpbStr: v })}
                              onCommit={(v) => {
                                commit("targetPBNextYear", parseAmount(v));
                                clearDraft(["tpbStr"]);
                              }}
                            />
                          </FieldRow>
                        )}

                        {/* Target PB Criteria */}
                        {!hid("targetPBCriteria") && (
                          <FieldRow
                            label="Target PB Criteria"
                            exc={excEach((rec) => (
                              <ReadOnlyInput value={dash(rec.criteria)} />
                            ))}
                            prev={
                              <ReadOnlyInput
                                value={dash(
                                  employee.currentTargetPBCriteria ??
                                    employee.targetPBCriteria,
                                )}
                              />
                            }
                          >
                            <textarea
                              key={`${employee.id}-targetPBCriteria`}
                              defaultValue={blankStr(employee.targetPBCriteria)}
                              onBlur={(e) =>
                                commit("targetPBCriteria", e.target.value)
                              }
                              rows={2}
                              disabled={!canEditF("targetPBCriteria")}
                              title={
                                canEditF("targetPBCriteria")
                                  ? undefined
                                  : LOCKED_TITLE
                              }
                              className="h-[30px] w-full min-w-0 resize-none rounded border px-2.5 py-1 text-[12.5px] outline-none focus:border-[#0B7A75]"
                              style={
                                canEditF("targetPBCriteria")
                                  ? fieldStyle(isEdited("targetPBCriteria"))
                                  : lockedStyle
                              }
                            />
                          </FieldRow>
                        )}

                        {/* Designation / New Title */}
                        {!(hid("designation") && hid("newTitle")) && (
                          <FieldRow
                            label="Designation / New Title"
                            hidePrev={hid("designation")}
                            exc={excEach((rec) => (
                              <ReadOnlyInput
                                value={dash(
                                  rec.designation === "—"
                                    ? ""
                                    : rec.designation,
                                )}
                              />
                            ))}
                            prev={
                              <ReadOnlyInput
                                value={dash(employee.designation)}
                              />
                            }
                            diff={
                              <span style={{ ...subNote, fontWeight: 600 }}>
                                {hid("eligibleForPromotion")
                                  ? null
                                  : `Eligible: ${dash(employee.eligibleForPromotion)}`}
                              </span>
                            }
                          >
                            {!hid("newTitle") && (
                              <select
                                key={`${employee.id}-newTitle`}
                                value={
                                  employee.newTitle ||
                                  employee.designation ||
                                  ""
                                }
                                onChange={(e) =>
                                  handleNewTitleChange(e.target.value)
                                }
                                disabled={!titleEditable}
                                title={titleEditable ? undefined : LOCKED_TITLE}
                                className="h-[30px] w-full min-w-0 rounded border px-1.5 text-[12.5px] outline-none focus:border-[#0B7A75]"
                                style={
                                  titleEditable
                                    ? fieldStyle(isEdited("newTitle"))
                                    : lockedStyle
                                }
                              >
                                {titleOptions.map((t) => {
                                  const v =
                                    typeof t === "string"
                                      ? t
                                      : (t?.value ?? t?.label);
                                  const l =
                                    typeof t === "string"
                                      ? t
                                      : (t?.label ?? t?.value);
                                  return (
                                    <option key={v} value={v}>
                                      {l}
                                    </option>
                                  );
                                })}
                              </select>
                            )}
                          </FieldRow>
                        )}

                        {/* Comp Manager Remarks */}
                        {!hid("compManagerRemarks") && (
                          <FieldRow
                            label="Comp Manager Remarks"
                            exc={excEach((rec) => (
                              <ReadOnlyInput value={dash(rec.remarks)} />
                            ))}
                            prev={
                              <ReadOnlyInput
                                value={dash(
                                  baselineRef.current[employee.id]
                                    ?.compManagerRemarks,
                                )}
                              />
                            }
                          >
                            <textarea
                              key={`${employee.id}-compManagerRemarks`}
                              defaultValue={blankStr(
                                employee.compManagerRemarks,
                              )}
                              onBlur={(e) =>
                                commit("compManagerRemarks", e.target.value)
                              }
                              rows={2}
                              placeholder="Add remarks for this cycle"
                              disabled={!canEditF("compManagerRemarks")}
                              title={
                                canEditF("compManagerRemarks")
                                  ? undefined
                                  : LOCKED_TITLE
                              }
                              className="w-full min-w-0 resize-none rounded border px-2.5 py-1.5 text-[12.5px] outline-none focus:border-[#0B7A75]"
                              style={
                                canEditF("compManagerRemarks")
                                  ? fieldStyle(isEdited("compManagerRemarks"))
                                  : lockedStyle
                              }
                            />
                          </FieldRow>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Counter + Previous / Save & next: normal flow, always visible */}
              <div
                className="ds-foot"
                style={{ borderTop: `1px solid ${LINE}` }}
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="text-[13px]" style={{ color: MUTED }}>
                    <b style={{ color: INK }}>{safeIndex + 1}</b> of{" "}
                    {rows.length} · {scopeLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    {exceptionalMode && onExceptionalSendForApproval &&
                      ["approved", "sent back"].includes(currentExceptionalRequestStatus.toLowerCase()) && (
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => onExceptionalSendForApproval(employee, { offer: liveCtc, lastYearCtc: ctcCompare.lastCtc })}
                          disabled={exceptionalSaving || exceptionalSending || exceptionalWithdrawing || readOnlyCycle || !detailEditable}
                          className="rounded px-3 py-[5px] text-[12px] font-bold disabled:opacity-50"
                          style={{ background: "#0B7A75", color: "#fff" }}
                        >
                          {exceptionalSending ? "Sending…" : currentExceptionalRequestStatus.toLowerCase() === "sent back" ? "Resend for approval" : "Send for approval"}
                        </button>
                      )}
                    {exceptionalMode && onExceptionalReview &&
                      currentExceptionalRequestStatus.toLowerCase() === "in approval" && (
                        <>
                          <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onExceptionalReview(employee, "send_back")}
                            disabled={exceptionalReviewing || readOnlyCycle}
                            className="rounded border px-3 py-[5px] text-[12px] font-semibold disabled:opacity-50"
                            style={{ borderColor: "#17365d", color: "#17365d", background: "#fff" }}
                          >
                            Send back
                          </button>
                          <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onExceptionalReview(employee, "reject")}
                            disabled={exceptionalReviewing || readOnlyCycle}
                            className="rounded border px-3 py-[5px] text-[12px] font-semibold disabled:opacity-50"
                            style={{ borderColor: "#B42318", color: "#B42318", background: "#fff" }}
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => onExceptionalReview(employee, "approve")}
                            disabled={exceptionalReviewing || readOnlyCycle}
                            className="rounded px-3 py-[5px] text-[12px] font-bold disabled:opacity-50"
                            style={{ background: "#15803D", color: "#fff" }}
                          >
                            Approve
                          </button>
                        </>
                      )}
                    {exceptionalMode && onExceptionalWithdraw &&
                      ["in approval", "sent back"].includes(currentExceptionalRequestStatus.toLowerCase()) && (
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => onExceptionalWithdraw(employee)}
                          disabled={exceptionalSaving || exceptionalSending || exceptionalWithdrawing || readOnlyCycle || !detailEditable}
                          className="rounded border px-3 py-[5px] text-[12px] font-semibold disabled:opacity-50"
                          style={{ borderColor: "#B42318", color: "#B42318", background: "#fff" }}
                        >
                          {exceptionalWithdrawing ? "Withdrawing…" : "Withdraw"}
                        </button>
                      )}
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => goTo(safeIndex - 1)}
                      disabled={safeIndex <= 0}
                      className="rounded border px-3 py-[5px] text-[12.5px] font-semibold"
                      style={{
                        borderColor: LINE,
                        background: "#fff",
                        color: safeIndex <= 0 ? "#9AA7B4" : INK,
                      }}
                    >
                      ‹ Previous
                    </button>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => goTo(safeIndex + 1)}
                      className="rounded px-3.5 py-[5px] text-[12.5px] font-bold"
                      style={{ background: NAVY, color: "#fff" }}
                    >
                      Save &amp; next ›
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* EMPLOYEE INFO panel (was "Feedback") */}
            {cardOpen && (
              <aside className="ds-side" aria-label="Employee Info">
                <DetailSidePanel
                  employee={panelEmployee}
                  rows={rows}
                  priorCycles={normalPrior}
                  feedbackItems={feedbackData.items}
                  currentCycleName={currentCycleName}
                  live={panelLive}
                  budget={panelBudget}
                  audit={cachedAudit}
                  budgetCtx={budgetContext}
                  onViewBudget={handleViewBudget}
                  width={panelWidth}
                  maxWidth={panelMax}
                  onWidthChange={setFeedbackWidth}
                  onClose={closePanel}
                />
              </aside>
            )}

            {/* Closed panels: dark tabs on the right edge, like Bulk Edit */}
            {!cardOpen && (
              <aside className="ds-rail" aria-label="Side panels">
                <button
                  type="button"
                  className="ds-tab"
                  onClick={() => setCardOpen(true)}
                  aria-label="Open Employee Info"
                >
                  Employee Info ‹
                </button>
              </aside>
            )}
          </div>
        )}
      </div>

      {/* ============ SCREEN 2 - scroll the page to reach history ============ */}
      {employee && renderBeforeHistory ? renderBeforeHistory(employee) : null}

      {employee ? (
        <section className="ds-card ds-hist" aria-label="Employee history">
          <div
            className="shrink-0 px-4 py-2 text-[14px] font-extrabold"
            style={{ background: NAVY, color: "#fff" }}
          >
            Employee History — {hid("name") ? employee.empId : employee.name} ·{" "}
            {cycleCountText([{}, ...priorCycles])}
          </div>

          <div className="ds-scroll">
            <div ref={histGridRef}>
              <div
                className="grid text-[11.5px] font-bold"
                style={{
                  gridTemplateColumns: histGrid(histWidths),
                  background: SOFT,
                  color: INK,
                  borderBottom: `1px solid ${LINE}`,
                }}
              >
                {[
                  { key: "cycle", label: "Appraisal Cycle Name", formula: "" },
                  ...(histShowDesignation
                    ? [
                        {
                          key: "designation",
                          label: "Designation",
                          formula: "",
                        },
                      ]
                    : []),
                  ...histShown.map(({ col }) => col),
                ].map((c, i, all) => (
                  <div
                    key={c.key}
                    style={{
                      position: "relative",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "flex-start",
                      textAlign: "center",
                      padding: "6px 6px",
                      lineHeight: 1.2,
                      overflowWrap: "anywhere",
                      borderRight: `1px solid ${LINE}`,
                      minWidth: 0,
                    }}
                  >
                    <div>{c.label}</div>
                    {c.note ? (
                      <div style={{ fontSize: 10, fontWeight: 400 }}>
                        {c.note}
                      </div>
                    ) : null}
                    <div
                      style={{
                        minHeight: 14,
                        color: "#1d4ed8",
                        fontWeight: 700,
                        fontSize: 11,
                      }}
                    >
                      {c.formula}
                    </div>
                    {i < all.length - 1 ? (
                      <span
                        role="separator"
                        aria-orientation="vertical"
                        title="Drag to resize · double-click to reset"
                        onMouseDown={(e) =>
                          startHistResize(i, e, histGridRef.current)
                        }
                        onDoubleClick={resetHistWidths}
                        style={{
                          position: "absolute",
                          right: -3,
                          top: 0,
                          height: "100%",
                          width: 6,
                          cursor: "col-resize",
                          zIndex: 2,
                        }}
                      />
                    ) : null}
                  </div>
                ))}
              </div>

              {/* current cycle row */}
              {liveHist
                ? (() => {
                    // Compared with the row right below it (an exception is not skipped).
                    const last = priorCycles[0] ? priorVals(priorCycles[0]) : null;
                    const cur = [
                      baseNow,
                      0,
                      liveHist.pbTotal,
                      liveHist.rb,
                      liveHist.bonus,
                      liveHist.hike,
                      liveCtc,
                      liveHist.tpb,
                      liveBase,
                    ];
                    return (
                      <div
                        className="grid items-stretch text-[12px]"
                        style={{
                          gridTemplateColumns: histGrid(histWidths),
                          background: "#FFF8D6",
                          borderBottom: `1px solid ${LINE}`,
                        }}
                      >
                        <div
                          style={histTextCell({
                            padding: "4px 10px",
                            color: LTEAL,
                            fontWeight: 800,
                          })}
                        >
                          {currentCycleName} ★
                        </div>
                        {histShowDesignation && (
                          <div
                            style={histTextCell({
                              textAlign: "center",
                              color: INK,
                            })}
                          >
                            {feedbackDesignation(
                              feedbackData.items,
                              currentCycleName,
                            ) ||
                              (String(employee.eligibleForPromotion || "").toLowerCase() === "yes" &&
                              employee.newTitle
                                ? employee.newTitle
                                : employee.designation) ||
                              "—"}
                          </div>
                        )}
                        {histShown.map(({ slot: i }) => (
                          <HistCell
                            key={i}
                            value={cur[i]}
                            prev={last ? last[i] : null}
                          />
                        ))}
                      </div>
                    );
                  })()
                : null}

              {/* prior cycles */}
              {priorCycles.map((h, i) => {
                const vals = priorVals(h);
                const exc = isExceptionRecord(h);
                // The next normal cycle continues from the previous NORMAL cycle (skips exceptions).
                // An exception is compared with the cycle right before it, so it
                // shows its own change line like every other row.
                // Every row (exceptions included) is compared with the row right
                // below it, so an exception cycle is not skipped.
                const olderRec = priorCycles[i + 1] || null;
                const older = olderRec ? priorVals(olderRec) : null;
                return (
                  <div
                    key={`${normalizeYearKey(h.cycleName || h.year)}-${i}`}
                    className="grid items-stretch text-[12px]"
                    style={{
                      gridTemplateColumns: histGrid(histWidths),
                      background: exc ? EXCEPTION_ROW_BG : "#fff",
                      fontStyle: exc ? "italic" : undefined,
                      borderBottom: `1px solid ${LINE}`,
                    }}
                  >
                    <div
                      style={histTextCell({
                        padding: "4px 10px",
                        fontWeight: exc ? 600 : 700,
                        color: exc ? EXCEPTION_NAME : INK,
                      })}
                    >
                      {h.cycleName || h.year}
                    </div>
                    {histShowDesignation && (
                      <div
                        style={histTextCell({
                          textAlign: "center",
                          color: exc ? EXCEPTION_TEXT : INK,
                        })}
                      >
                        {feedbackDesignation(
                          feedbackData.items,
                          h.cycleName,
                          h.year,
                        ) ||
                          (h.designation && h.designation !== "—"
                            ? h.designation
                            : h.title && h.title !== "—"
                              ? h.title
                              : "") ||
                          "—"}
                      </div>
                    )}
                    {histShown.map(({ slot: c }) => (
                      <HistCell
                        key={c}
                        value={vals[c]}
                        prev={older ? older[c] : null}
                        exc={exc}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {historyState?.loading ? (
              <div className="px-4 py-3 text-[12px]" style={{ color: MUTED }}>
                Loading history…
              </div>
            ) : null}
            {historyState?.error ? (
              <div className="px-4 py-3 text-[12px]" style={{ color: RED }}>
                {historyState.error}
              </div>
            ) : null}
            {!historyState?.loading &&
            !historyState?.error &&
            priorCycles.length === 0 ? (
              <div className="px-4 py-3 text-[12px]" style={{ color: MUTED }}>
                No earlier cycles on record.
              </div>
            ) : null}
          </div>

          <div
            className="flex shrink-0 flex-wrap items-center gap-4 border-t px-4 py-2 text-[11.5px]"
            style={{ borderColor: LINE, color: MUTED }}
          >
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-[12px] w-[12px] rounded-[3px] border"
                style={{ background: "#FFF8D6", borderColor: "#E8D98A" }}
              />
              This cycle (not yet final)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-[12px] w-[12px] rounded-[3px]"
                style={{ background: GREEN }}
              />
              Increase vs previous cycle
            </span>
            <span className="inline-flex items-center gap-1.5">
              <i
                className="inline-block h-[12px] w-[12px] rounded-[3px]"
                style={{ background: RED }}
              />
              Decrease
            </span>
            {priorCycles.some(isExceptionRecord) ? (
              <span className="inline-flex items-center gap-1.5">
                <i
                  className="inline-block h-[12px] w-[12px] rounded-[3px] border"
                  style={{
                    background: EXCEPTION_ROW_BG,
                    borderColor: "#D4DBE5",
                  }}
                />
                Exception (between cycles)
              </span>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}

export default DetailScreenPage;