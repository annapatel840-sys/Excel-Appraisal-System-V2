// // import { useEffect, useMemo, useRef, useState } from "react";
// // import { useCatalystUser } from "@/lib/catalyst-auth";
// // import { useAccess } from "@/lib/access-store";
// // import { useBudget, techEdOwnerForLogin } from "@/lib/budget-store";
// // import { useAppraisal } from "@/lib/appraisal-store";
// // import { TechEdBudgetMasterPage } from "./TechEdBudgetMasterPage";
// // import { payrollCycleRequest } from "@/lib/payroll-cycle-api";

// // const NAVY = "#102A43";
// // const TEAL = "#2F6FED";
// // const BORDER = "#D5DFEB";
// // const BUDGET_AUDIT_STORAGE_KEY = "excel-appraisal-budget-audit-v1";
// const EMPTY_BUDGET_CYCLE_SNAPSHOT = Object.freeze({});

// // function readBudgetAudit() {
// //   if (typeof window === "undefined") return { org: [], techEd: [] };
// //   try {
// //     const parsed = JSON.parse(
// //       window.localStorage.getItem(BUDGET_AUDIT_STORAGE_KEY) || "{}",
// //     );
// //     return {
// //       org: Array.isArray(parsed.org) ? parsed.org : [],
// //       techEd: Array.isArray(parsed.techEd) ? parsed.techEd : [],
// //     };
// //   } catch (_) {
// //     return { org: [], techEd: [] };
// //   }
// // }

// // function recordBudgetAudit(kind, entries) {
// //   if (
// //     typeof window === "undefined" ||
// //     !Array.isArray(entries) ||
// //     !entries.length
// //   )
// //     return;
// //   try {
// //     const current = readBudgetAudit();
// //     const key = kind === "org" ? "org" : "techEd";
// //     current[key] = [...entries, ...current[key]].slice(0, 2000);
// //     window.localStorage.setItem(
// //       BUDGET_AUDIT_STORAGE_KEY,
// //       JSON.stringify(current),
// //     );
// //     window.dispatchEvent(new CustomEvent("appraisal:budget-audit-updated"));
// //   } catch (error) {
// //     // Audit-storage restrictions must not misreport a successfully saved budget as failed.
// //     console.error("Could not persist local budget audit history:", error);
// //   }
// // }

// // // "Original" budgets are captured the first time a budget is marked and kept
// // // in this browser, so later % changes only move the Updated figures.
// // const ORIGINAL_SNAPSHOT_KEY = "excel-appraisal-budget-original-v1";

// // function readOriginalSnapshots() {
// //   if (typeof window === "undefined") return {};
// //   try {
// //     const parsed = JSON.parse(
// //       window.localStorage.getItem(ORIGINAL_SNAPSHOT_KEY) || "{}",
// //     );
// //     return parsed && typeof parsed === "object" ? parsed : {};
// //   } catch (_) {
// //     return {};
// //   }
// // }

// // function writeOriginalSnapshots(value) {
// //   if (typeof window === "undefined") return;
// //   try {
// //     window.localStorage.setItem(ORIGINAL_SNAPSHOT_KEY, JSON.stringify(value));
// //   } catch (_) {
// //     // Storage may be blocked; the screen still works from server values.
// //   }
// // }

// // /* ---------- helpers ---------- */
// // function normalizeOwnerKey(value) {
// //   const text = String(value || "")
// //     .trim()
// //     .toLowerCase()
// //     .replace(/\s+/g, " ");
// //   // Only treat an ID-looking prefix as an ID. A plain name (including names
// //   // containing hyphens) must remain a searchable owner value.
// //   const pair = text.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
// //   return pair ? pair[1] : text;
// // }

// // function canonicalOwnerKey(value, employees = []) {
// //   const raw = String(value || "").trim();
// //   if (!raw) return "";
// //   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
// //   const rawId = pair ? pair[1].trim() : "";
// //   const rawName = pair ? pair[2].trim() : raw;
// //   const valuesFor = (employee) =>
// //     [
// //       employee.row_id,
// //       employee.ROWID,
// //       employee.emp_id,
// //       employee.employee_id,
// //       employee.name,
// //       employee.employee_name,
// //       employee.emp_name,
// //       employee.email,
// //       employee.email_id,
// //     ]
// //       .filter(Boolean)
// //       .map(normalizeOwnerKey);
// //   const matched = employees.find((employee) => {
// //     const values = valuesFor(employee);
// //     return (
// //       values.includes(normalizeOwnerKey(raw)) ||
// //       (rawId && values.includes(normalizeOwnerKey(rawId))) ||
// //       (rawName && values.includes(normalizeOwnerKey(rawName)))
// //     );
// //   });
// //   if (matched) {
// //     const id = String(matched.emp_id || matched.employee_id || "").trim();
// //     const name = String(
// //       matched.name || matched.employee_name || matched.emp_name || "",
// //     ).trim();
// //     return normalizeOwnerKey(id || name || raw);
// //   }
// //   return normalizeOwnerKey(rawId || raw);
// // }

// // function ownerName(value, employees = []) {
// //   const raw = String(value || "").trim();
// //   if (!raw) return "Unassigned";
// //   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
// //   const rawId = pair ? pair[1].trim() : "";
// //   const rawName = pair ? pair[2].trim() : raw;
// //   const person = employees.find((employee) => {
// //     const id = String(employee.emp_id || employee.employee_id || "").trim();
// //     const name = String(
// //       employee.name || employee.employee_name || employee.emp_name || "",
// //     ).trim();
// //     const email = String(employee.email || employee.email_id || "").trim();
// //     return [id, name, email].some(
// //       (candidate) =>
// //         candidate &&
// //         [
// //           normalizeOwnerKey(raw),
// //           normalizeOwnerKey(rawId),
// //           normalizeOwnerKey(rawName),
// //         ]
// //           .filter(Boolean)
// //           .includes(normalizeOwnerKey(candidate)),
// //     );
// //   });
// //   if (person) {
// //     const id = String(person.emp_id || person.employee_id || "").trim();
// //     const name = String(
// //       person.name || person.employee_name || person.emp_name || "",
// //     ).trim();
// //     return id && name ? id + " - " + name : name || id || raw;
// //   }
// //   return pair ? pair[2].trim() : raw;
// // }

// // function amount(value) {
// //   if (typeof value === "number") return Number.isFinite(value) ? value : 0;
// //   if (value === null || value === undefined || value === "") return 0;
// //   const n = Number(
// //     String(value)
// //       .trim()
// //       .replace(/[₹,\s]/g, "")
// //       .replace(/^(?:INR|Rs\.?)/i, ""),
// //   );
// //   return Number.isFinite(n) ? n : 0;
// // }

// // // Amount with Indian grouping (no lakh rounding), e.g. 12,34,567.50
// // const INR = new Intl.NumberFormat("en-IN", {
// //   minimumFractionDigits: 0,
// //   maximumFractionDigits: 0,
// // });
// // function money(value) {
// //   return INR.format(amount(value));
// // }

// // // Select the whole value when a % field gets focus (click or Tab).
// // function selectOnFocus(event) {
// //   const input = event.currentTarget;
// //   requestAnimationFrame(() => {
// //     if (document.activeElement === input) input.select();
// //   });
// // }

// // // Two-decimal percentage for the summary tiles.
// // function pct2(value) {
// //   return Number(value || 0).toFixed(2) + "%";
// // }

// // // Budget = base x % / 100 (same rule as the Tech ED screens and the budget engine).
// // function bud(base, pct) {
// //   return (amount(base) * amount(pct)) / 100;
// // }

// // // Original / Updated for one Tech ED row. Updated always follows base x %.
// // // A stored "calculated" figure is the original snapshot; values saved under
// // // the older base x (1 + %) rule are larger than the base, so they are ignored.
// // function deriveRowBudgets(base, pct, pctSet, calculated) {
// //   const updated = pctSet ? bud(base, pct) : 0;
// //   const original = snapshotBudget(calculated, base) || updated;
// //   return { original, updated };
// // }

// // // The "original" snapshot is the budget captured the first time a % was applied.
// // // Snapshots saved under the older base x (1 + %) rule are above the base; taking
// // // the base off gives the same figure under base x % / 100.
// // function snapshotBudget(calculated, base) {
// //   const value = amount(calculated);
// //   const b = amount(base);
// //   if (value <= 0) return 0;
// //   return value > b + 0.5 ? Math.max(value - b, 0) : value;
// // }

// // function dateText(value) {
// //   if (!value) return "—";
// //   const p = String(value).split("-");
// //   if (p.length !== 3) return value;
// //   return (
// //     p[2] +
// //     "-" +
// //     [
// //       "Jan",
// //       "Feb",
// //       "Mar",
// //       "Apr",
// //       "May",
// //       "Jun",
// //       "Jul",
// //       "Aug",
// //       "Sep",
// //       "Oct",
// //       "Nov",
// //       "Dec",
// //     ][Number(p[1]) - 1]
// //   );
// // }

// // function Panel({ title, count, open, onToggle, children }) {
// //   return (
// //     <section
// //       className="overflow-hidden rounded-[10px] border bg-white shadow-[0_1px_2px_rgba(18,48,79,.06)]"
// //       style={{ borderColor: BORDER }}
// //     >
// //       <button
// //         type="button"
// //         onClick={onToggle}
// //         aria-expanded={open}
// //         className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] font-semibold tracking-[.15px] text-white"
// //         style={{ background: NAVY }}
// //       >
// //         <span>
// //           {title}
// //           {count ? (
// //             <span className="ml-2 font-normal text-[#d6e4f5]">{count}</span>
// //           ) : null}
// //         </span>
// //         <span className="text-[12px]">{open ? "▾" : "▸"}</span>
// //       </button>
// //       {open ? children : null}
// //     </section>
// //   );
// // }

// // /* Audit table: header alignment matches value alignment (numbers right, text left). */
// // const AUDIT_COLS = [
// //   ["Date", false],
// //   ["Owner", false],
// //   ["Old %", true],
// //   ["New %", true],
// //   ["Budget Before", true],
// //   ["Budget After", true],
// //   ["Changed By", false],
// //   ["Reason", false],
// // ];

// // /* Date-range filter shown in the Date column header (replaces the old
// //    From / To bar). Filtering is UI only: it narrows the rows already loaded. */
// // function DateRangeFilter({ value, onChange }) {
// //   const [open, setOpen] = useState(false);
// //   const [draft, setDraft] = useState(value);
// //   const [style, setStyle] = useState({});
// //   const btnRef = useRef(null);
// //   const panelRef = useRef(null);
// //   const active = Boolean(value.from || value.to);

// //   useEffect(() => {
// //     if (!open) return undefined;
// //     const onDown = (event) => {
// //       if (
// //         panelRef.current?.contains(event.target) ||
// //         btnRef.current?.contains(event.target)
// //       )
// //         return;
// //       setOpen(false);
// //     };
// //     const onKey = (event) => event.key === "Escape" && setOpen(false);
// //     const close = () => setOpen(false);
// //     document.addEventListener("mousedown", onDown, true);
// //     document.addEventListener("keydown", onKey);
// //     window.addEventListener("scroll", close, true);
// //     window.addEventListener("resize", close);
// //     return () => {
// //       document.removeEventListener("mousedown", onDown, true);
// //       document.removeEventListener("keydown", onKey);
// //       window.removeEventListener("scroll", close, true);
// //       window.removeEventListener("resize", close);
// //     };
// //   }, [open]);

// //   const toggle = () => {
// //     if (open) return setOpen(false);
// //     const rect = btnRef.current.getBoundingClientRect();
// //     const width = 230;
// //     setStyle({
// //       position: "fixed",
// //       top: rect.bottom + 4,
// //       left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
// //       width,
// //       zIndex: 999999,
// //     });
// //     setDraft(value);
// //     setOpen(true);
// //   };

// //   const apply = () => {
// //     let { from, to } = draft;
// //     if (from && to && from > to) [from, to] = [to, from];
// //     onChange({ from, to });
// //     setOpen(false);
// //   };
// //   const clear = () => {
// //     onChange({ from: "", to: "" });
// //     setDraft({ from: "", to: "" });
// //     setOpen(false);
// //   };
// //   const input =
// //     "mt-1 h-8 w-full rounded border border-[#cbd3df] px-2 text-[12px] font-normal text-[#0f1f33]";

// //   return (
// //     <span className="relative inline-flex align-middle">
// //       <button
// //         ref={btnRef}
// //         type="button"
// //         onClick={toggle}
// //         title="Filter Date"
// //         aria-label="Filter Date"
// //         aria-expanded={open}
// //         className={
// //           "ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded " +
// //           (active
// //             ? "bg-[#102A43] text-white"
// //             : "text-[#64748b] hover:bg-[#e8edf3]")
// //         }
// //       >
// //         <svg
// //           width="12"
// //           height="12"
// //           viewBox="0 0 24 24"
// //           fill="none"
// //           stroke="currentColor"
// //           strokeWidth="2.2"
// //           strokeLinecap="round"
// //           strokeLinejoin="round"
// //           aria-hidden="true"
// //         >
// //           <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
// //         </svg>
// //       </button>
// //       {open && (
// //         <div
// //           ref={panelRef}
// //           style={style}
// //           className="rounded-lg border border-[#d7dce3] bg-white p-3 text-left text-[12px] font-semibold text-[#334155] shadow-xl"
// //         >
// //           <label className="block">
// //             From
// //             <input
// //               type="date"
// //               value={draft.from}
// //               onChange={(e) => setDraft({ ...draft, from: e.target.value })}
// //               className={input}
// //             />
// //           </label>
// //           <label className="mt-2 block">
// //             To
// //             <input
// //               type="date"
// //               value={draft.to}
// //               onChange={(e) => setDraft({ ...draft, to: e.target.value })}
// //               className={input}
// //             />
// //           </label>
// //           <div className="mt-3 flex gap-2">
// //             <button
// //               type="button"
// //               onClick={apply}
// //               className="h-7 flex-1 rounded bg-[#102A43] text-[12px] font-semibold text-white"
// //             >
// //               Apply
// //             </button>
// //             <button
// //               type="button"
// //               onClick={clear}
// //               className="h-7 flex-1 rounded border border-[#cbd3df] text-[12px] font-semibold text-[#334155] hover:bg-[#f1f5f9]"
// //             >
// //               Clear
// //             </button>
// //           </div>
// //         </div>
// //       )}
// //     </span>
// //   );
// // }

// // function AuditTable({
// //   dateFilter,
// //   onDateFilter,
// //   rows,
// //   showOwner = true,
// //   ownerLabel = "Owner",
// //   budgetLabel = "Budget",
// // }) {
// //   const cols = AUDIT_COLS.filter(([h]) => showOwner || h !== "Owner").map(
// //     ([h, r]) => [
// //       h === "Owner"
// //         ? ownerLabel
// //         : h === "Budget Before"
// //           ? budgetLabel + " Before"
// //           : h === "Budget After"
// //             ? budgetLabel + " After"
// //             : h,
// //       r,
// //     ],
// //   );
// //   const td = "border-b border-[#edf0f4] px-4 py-2 align-middle ";
// //   return (
// //     <div className="w-full overflow-x-auto">
// //       <table className="w-full min-w-[980px] table-fixed border-collapse text-[12px] tabular-nums">
// //         <colgroup>
// //           {cols.map(([h]) => (
// //             <col key={h} />
// //           ))}
// //         </colgroup>
// //         <thead>
// //           <tr>
// //             {cols.map(([h, right]) => (
// //               <th
// //                 key={h}
// //                 className={
// //                   "border-b border-[#d7dce3] px-4 py-2 text-[11px] font-bold text-[#1e3a5f] " +
// //                   (right ? "text-right" : "text-left")
// //                 }
// //               >
// //                 {h}
// //                 {h === "Date" && onDateFilter ? (
// //                   <DateRangeFilter value={dateFilter} onChange={onDateFilter} />
// //                 ) : null}
// //               </th>
// //             ))}
// //           </tr>
// //         </thead>
// //         <tbody>
// //           {rows.length ? (
// //             rows.map((r, i) => (
// //               <tr key={i}>
// //                 <td className={td + "whitespace-nowrap"}>
// //                   {dateText(r.date)}
// //                   {r.time ? " " + r.time : ""}
// //                 </td>
// //                 {showOwner ? (
// //                   <td className={td + "font-bold"}>{r.owner}</td>
// //                 ) : null}
// //                 <td className={td + "text-right"}>
// //                   {r.from == null ? "—" : pct2(r.from)}
// //                 </td>
// //                 <td className={td + "text-right font-bold"}>{pct2(r.to)}</td>
// //                 <td className={td + "text-right"}>
// //                   {r.before == null ? "—" : money(r.before)}
// //                 </td>
// //                 <td className={td + "text-right"}>{money(r.after)}</td>
// //                 <td className={td}>{r.by}</td>
// //                 <td className={td}>{r.reason || "—"}</td>
// //               </tr>
// //             ))
// //           ) : (
// //             <tr>
// //               <td colSpan={cols.length} className="px-3 py-4 text-slate-500">
// //                 No changes in this date range.
// //               </td>
// //             </tr>
// //           )}
// //         </tbody>
// //       </table>
// //     </div>
// //   );
// // }

// // /* =====================================================================
// //    HR LOGIN
// //    ===================================================================== */
// // // [label, right-aligned, has column menu]
// // const HR_COLS = [
// //   ["Tech-ED", false, true],
// //   ["Budget Base", true, true],
// //   ["% Applied", false, true],
// //   ["Budget", true, true],
// //   ["Original", true, true],
// //   ["Updated", true, true],
// //   ["Original Count", true, true],
// //   ["Current Count", true, true],
// //   ["Reason", false, false],
// //   ["Update", false, false],
// //   ["Last Changed", false, false],
// // ];

// // const BUDGET_MASTER_CSS = `
// // .bm-root{--ink:#111827;--muted:#6B7280;--navy:#102A43;--link:#1559A6;--line:#E5E7EB;--th-bg:#E6EEF8;--th-line:#C9D8EC;--row-odd:#FBFCFE;--row-even:#F2F5F9;--row-hover:#EAF2FF;--rl-bg:#EEF3FA;--info-bg:#DCEBFF;--info-border:#B9D3F5;--info:#1D4FA8;--main:#2F6FED;--edited:#FFE066;--edited-border:#C9A400;--err:#C0392B;--ok:#15803D;width:100%;padding:12px;background:#D5DFEB;border-radius:14px;color:var(--ink);font-family:"Inter","Segoe UI",Arial,sans-serif;font-size:12.5px;font-variant-numeric:tabular-nums}
// // .bm-root *{box-sizing:border-box}
// // .bm-root :where(button,input,select){font:inherit;color:inherit}
// // .bm-root button:focus-visible,.bm-root input:focus-visible{outline:2px solid #2F6FED;outline-offset:2px}
// // .bm-root input[type=number]{-moz-appearance:textfield;appearance:textfield}
// // .bm-root input[type=number]::-webkit-outer-spin-button,.bm-root input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
// // .bm-sheet{display:flex;flex-direction:column;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px 0;overflow:hidden}
// // .bm-mut{color:var(--muted)}.bm-dn{color:var(--err)}.bm-up{color:var(--ok)}

// // .bm-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border:1px solid;border-radius:8px;padding:9px 12px;line-height:1.45;font-weight:600}
// // .bm-alert-warning{border-color:#f2d27a;background:#fff8e1;color:#7a4b00}
// // .bm-alert-error{border-color:#e7b5ad;background:#fff5f3;color:#7c2d12}
// // .bm-alert button{border:0;background:none;font-weight:700;cursor:pointer}

// // .bm-pans{display:grid;grid-template-columns:1fr 1fr;gap:12px}
// // .bm-pan{min-width:0;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
// // .bm-pan-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px;font-size:12.5px}
// // .bm-pan-head b{color:var(--navy);font-size:13px}
// // .bm-pan-row{display:flex;align-items:flex-end;gap:10px}
// // .bm-pan-row label{display:block}
// // .bm-pan-row label.bm-grow{flex:1;min-width:0}
// // .bm-pan-row small{display:block;margin-bottom:3px;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// // .bm-hint{flex:1 1 auto;min-width:0;padding-bottom:9px;color:var(--muted);font-size:11.5px}

// // .bm-pin{width:84px;border:1px solid #9CA3AF;border-radius:5px;padding:5px 8px;background:#fff;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
// // .bm-pin:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// // .bm-pin-big{height:34px;width:84px;font-size:16px;font-weight:800;color:var(--navy)}
// // .bm-pin::placeholder{color:#9CA3AF;font-weight:600}
// // .bm-pin.ed{background:var(--edited);border-color:var(--edited-border)}
// // .bm-txt{width:100%;min-width:0;height:34px;border:1px solid #D1D5DB;border-radius:6px;padding:6px 10px;background:#fff}
// // .bm-txt:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// // .bm-txt::placeholder{color:#9CA3AF}

// // .bm-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border:1px solid #D1D5DB;background:#fff;border-radius:6px;padding:6px 12px;font-weight:700;white-space:nowrap;cursor:pointer}
// // .bm-btn:hover:not(:disabled){background:#F9FAFB}
// // .bm-btn:disabled{opacity:.45;cursor:not-allowed}
// // .bm-btn-main{background:var(--main);border-color:var(--main);color:#fff;font-weight:800;text-transform:capitalize;letter-spacing:.03em}
// // .bm-btn-main:hover:not(:disabled){background:#2560d4}

// // .bm-tiles{display:flex;gap:8px;flex-wrap:wrap}
// // .bm-tile{flex:1;min-width:110px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;background:#fff}
// // .bm-tile small{display:block;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// // .bm-tile b{display:block;margin-top:2px;color:var(--navy);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
// // .bm-tile em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;font-weight:700}
// // .bm-tile-hl{background:var(--info-bg);border-color:var(--info-border)}

// // .bm-chip{align-self:flex-start;display:inline-block;background:var(--th-bg);color:var(--navy);border:1px solid var(--th-line);border-radius:5px;padding:3px 9px;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:capitalize}

// // .bm-tw{border:1px solid var(--th-line);border-radius:8px;overflow:auto;max-height:68vh}
// // .bm-table{width:100%;border-collapse:collapse}
// // .bm-table th{position:sticky;top:0;z-index:4;background:var(--th-bg);color:var(--navy);font-size:10.5px;font-weight:700;text-align:left;padding:9px 11px;border-bottom:1px solid var(--th-line);vertical-align:top;line-height:1.25;white-space:normal}
// // .bm-table td{padding:8px 11px;border-bottom:1px solid #F0F1F3;white-space:nowrap;vertical-align:top;font-variant-numeric:tabular-nums}
// // .bm-table .bm-n{text-align:right}
// // .bm-table tbody tr.bm-bo td{background:var(--row-odd)}
// // .bm-table tbody tr.bm-be td{background:var(--row-even)}
// // /* frozen first column, sticky header and Total row */
// // .bm-table th:first-child,.bm-table td:first-child{min-width:150px}
// // .bm-table th:first-child{left:0;z-index:6}
// // .bm-table tbody tr:not(.bm-sub):not(.bm-tot) td:first-child{position:sticky;left:0;z-index:2;box-shadow:inset -1px 0 0 var(--th-line)}
// // .bm-table tr.bm-tot td{position:sticky;bottom:0;z-index:3}
// // .bm-table tr.bm-tot td:first-child{left:0;z-index:5}
// // .bm-dd{display:inline-block;margin-left:4px;border:1px solid var(--th-line);background:#fff;border-radius:4px;font-size:9px;line-height:14px;min-width:16px;height:16px;padding:0;text-align:center;color:var(--navy);cursor:pointer;vertical-align:middle}
// // .bm-table th.bm-filt .bm-dd::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#FFE066;border:1px solid #C9A400;margin-right:2px;vertical-align:middle}
// // .bm-gmenu{position:fixed;z-index:60;width:240px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(16,42,67,.18);padding:8px;font-size:11.5px;font-weight:600;max-height:70vh;overflow:auto}
// // .bm-gmenu .bm-gi{display:block;width:100%;text-align:left;background:none;border:0;padding:5px 6px;border-radius:5px;cursor:pointer;font-weight:600}
// // .bm-gmenu .bm-gi:hover{background:var(--row-hover)}
// // .bm-gmenu .bm-gi-check{display:flex;gap:6px;align-items:center}
// // .bm-gmenu hr{border:0;border-top:1px solid var(--line);margin:6px 0}
// // .bm-gmenu .bm-gl{color:var(--muted);font-size:10.5px;font-weight:800;text-transform:capitalize;letter-spacing:.05em;margin:2px 0 4px}
// // .bm-gmenu select,.bm-gmenu input[type=text]{width:100%;border:1px solid #D1D5DB;border-radius:5px;padding:4px 6px;font-size:11.5px;margin-bottom:4px;background:#fff}
// // .bm-gmenu .bm-gck{max-height:150px;overflow:auto;margin-top:2px}
// // .bm-gmenu .bm-gck label{display:flex;gap:6px;align-items:center;padding:2px 4px}
// // .bm-gmenu .bm-gb{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
// // .bm-btn-pri{background:var(--navy);border-color:var(--navy);color:#fff}
// // .bm-btn-pri:hover:not(:disabled){background:#17385a}
// // .bm-table tbody tr.bm-data:hover td{background:var(--row-hover)}
// // .bm-table td.bm-rl{background:var(--rl-bg)!important;color:var(--navy);font-weight:700;border-right:1px solid var(--th-line)}
// // .bm-table td.bm-in{background:#FFF9DC!important}
// // .bm-table tr.bm-edrow td.bm-rl{box-shadow:inset 4px 0 0 var(--edited-border)}
// // .bm-table tr.bm-sub>td{background:#fff!important;padding:0}
// // .bm-table tr.bm-tot td{background:var(--th-bg)!important;color:var(--navy);font-weight:800;border-top:1px solid var(--th-line)}
// // .bm-table td.bm-calc{font-weight:800;color:var(--info)}
// // .bm-tag{color:var(--muted);font-weight:500}
// // .bm-empty{padding:16px!important;color:var(--muted);text-align:left}
// // .bm-pin-cell{display:flex;align-items:center}
// // .bm-table .bm-pin{width:84px}
// // .bm-table .bm-pin.bad{border-color:var(--err);outline:1px solid var(--err)}
// // .bm-reason{width:150px;height:28px;font-size:12px}
// // .bm-ract{white-space:nowrap}
// // .bm-hbtn{border:1px solid #D1D5DB;border-radius:12px;padding:2px 9px;font-size:11px;color:#4B5563;background:#fff;cursor:pointer}
// // .bm-hbtn:disabled{opacity:.4;cursor:default}
// // .bm-hbtn-apply:not(:disabled){background:var(--main);color:#fff;border-color:var(--main);font-weight:700}
// // .bm-hbtn-apply:hover:not(:disabled){background:#2560d4}
// // .bm-hbtn-pub:not(:disabled){background:var(--navy);color:#fff;border-color:var(--navy)}
// // .bm-source{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
// // .bm-source-override{display:inline-flex;align-items:center;border-radius:5px;padding:2px 8px;font-size:11px;font-weight:700;background:#FEF6E7;color:#B7791F}
// // .bm-text-action{border:0;background:none;color:var(--link);font-size:11px;font-weight:600;cursor:pointer;padding:0 0 0 2px}
// // .bm-hist{padding:10px 14px;background:#fff}
// // .bm-root .bm-hist .w-full{min-width:900px}

// // .bm-foot{margin:0 -16px;padding:12px 16px;border-top:1px solid var(--info-border);background:var(--info-bg);color:var(--info);font-weight:700}

// // @media(max-width:1050px){.bm-pans{grid-template-columns:1fr}}
// // @media(max-width:760px){.bm-root{padding:8px}.bm-sheet{padding:12px 12px 0}.bm-foot{margin:0 -12px}.bm-pan-row{flex-wrap:wrap}}
// // `;

// // function deltaNode(from, to) {
// //   const d = to - from;
// //   if (Math.round(d) === 0) return <em className="bm-mut">no change</em>;
// //   const down = d < 0;
// //   return (
// //     <em className={down ? "bm-dn" : "bm-up"}>
// //       {down ? "▼" : "▲"} {money(Math.abs(d))} (
// //       {((Math.abs(d) / (from || 1)) * 100).toFixed(2)}%)
// //     </em>
// //   );
// // }

// // /* ---------- Excel-style column menu (sort, wrap, condition, value list) ---------- */
// // const MENU_OPS = [
// //   ["contains", "contains"],
// //   ["equals", "equals"],
// //   ["not", "does not equal"],
// //   ["gt", "is greater than"],
// //   ["lt", "is less than"],
// // ];

// // function cellNumber(value) {
// //   const t = String(value).replace(/[,\s%]/g, "");
// //   return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
// // }

// // function compareCells(x, y) {
// //   const nx = cellNumber(x);
// //   const ny = cellNumber(y);
// //   return !Number.isNaN(nx) && !Number.isNaN(ny)
// //     ? nx - ny
// //     : String(x).localeCompare(String(y));
// // }

// // function passesColumnFilter(filter, value) {
// //   if (filter.vals && !filter.vals.includes(value)) return false;
// //   if (filter.op && filter.val !== "") {
// //     const a = cellNumber(value);
// //     const b = cellNumber(filter.val);
// //     const L = value.toLowerCase();
// //     const R = filter.val.toLowerCase();
// //     if (filter.op === "contains" && !L.includes(R)) return false;
// //     if (filter.op === "equals" && L !== R && a !== b) return false;
// //     if (filter.op === "not" && (L === R || a === b)) return false;
// //     if (filter.op === "gt" && !(a > b)) return false;
// //     if (filter.op === "lt" && !(a < b)) return false;
// //   }
// //   return true;
// // }

// // function ColumnMenu({
// //   rect,
// //   values,
// //   filter,
// //   wrap,
// //   onSort,
// //   onWrap,
// //   onApply,
// //   onClear,
// // }) {
// //   const [op, setOp] = useState(filter?.op || "");
// //   const [val, setVal] = useState(filter?.val || "");
// //   const [search, setSearch] = useState("");
// //   const [checked, setChecked] = useState(() => new Set(filter?.vals || values));
// //   const shown = values.filter((v) =>
// //     v.toLowerCase().includes(search.toLowerCase()),
// //   );
// //   const allOn = shown.length > 0 && shown.every((v) => checked.has(v));
// //   const left = Math.max(8, Math.min(rect.left, window.innerWidth - 256));
// //   const top = Math.min(rect.bottom + 4, window.innerHeight - 120);

// //   function toggleAll(on) {
// //     setChecked((prev) => {
// //       const next = new Set(prev);
// //       shown.forEach((v) => (on ? next.add(v) : next.delete(v)));
// //       return next;
// //     });
// //   }

// //   function apply() {
// //     const on = values.filter((v) => checked.has(v));
// //     const next = {};
// //     if (on.length < values.length) next.vals = on;
// //     if (op && val.trim() !== "") {
// //       next.op = op;
// //       next.val = val.trim();
// //     }
// //     onApply(next.vals || next.op ? next : null);
// //   }

// //   return (
// //     <div className="bm-gmenu" data-bm-menu style={{ left, top }}>
// //       <button className="bm-gi" type="button" onClick={() => onSort(1)}>
// //         Sort ↑
// //       </button>
// //       <button className="bm-gi" type="button" onClick={() => onSort(-1)}>
// //         Sort ↓
// //       </button>
// //       <label className="bm-gi bm-gi-check">
// //         <input
// //           type="checkbox"
// //           checked={wrap}
// //           onChange={(e) => onWrap(e.target.checked)}
// //         />{" "}
// //         Wrap text in this column
// //       </label>
// //       <hr />
// //       <div className="bm-gl">Condition</div>
// //       <select value={op} onChange={(e) => setOp(e.target.value)}>
// //         <option value="">No condition</option>
// //         {MENU_OPS.map(([v, label]) => (
// //           <option key={v} value={v}>
// //             {label}
// //           </option>
// //         ))}
// //       </select>
// //       <input
// //         type="text"
// //         placeholder="Value"
// //         value={val}
// //         onChange={(e) => setVal(e.target.value)}
// //       />
// //       <hr />
// //       <input
// //         type="text"
// //         placeholder="Search"
// //         value={search}
// //         onChange={(e) => setSearch(e.target.value)}
// //       />
// //       <div className="bm-gck">
// //         <label>
// //           <input
// //             type="checkbox"
// //             checked={allOn}
// //             onChange={(e) => toggleAll(e.target.checked)}
// //           />{" "}
// //           Select all
// //         </label>
// //         {shown.map((v) => (
// //           <label key={v}>
// //             <input
// //               type="checkbox"
// //               checked={checked.has(v)}
// //               onChange={(e) =>
// //                 setChecked((prev) => {
// //                   const next = new Set(prev);
// //                   if (e.target.checked) next.add(v);
// //                   else next.delete(v);
// //                   return next;
// //                 })
// //               }
// //             />{" "}
// //             {v === "" ? "(blank)" : v}
// //           </label>
// //         ))}
// //       </div>
// //       <div className="bm-gb">
// //         <button className="bm-btn" type="button" onClick={onClear}>
// //           Clear
// //         </button>
// //         <button className="bm-btn bm-btn-pri" type="button" onClick={apply}>
// //           Apply
// //         </button>
// //       </div>
// //     </div>
// //   );
// // }

// // function HRApplyBudget() {
// //   const {
// //     budgetMasterRows = [],
// //     budgetDistributionRows = [],
// //     employeeRows = [],
// //     techEdOwners = [],
// //     currentUser = {},
// //     updateBudget,
// //     reload: reloadBudget,
// //     loading: budgetLoading,
// //     error: budgetError = "",
// //     budgetWarning = "",
// //   } = useBudget();
// //   // Dashboard is the source of truth for live Active + Eligible appraisal rows.
// //   const { rows: dashboardRows = [], readOnlyCycle } = useAppraisal();
// //   // Access rules (permissive when accessapi is unavailable).
// //   const access = useAccess();
// //   const canConfig =
// //     access.canScreen("budgetAllocation", "edit") &&
// //     access.canAction("changeBudgetConfig");
// //   const canAudit = access.canAction("viewAudit");
// //   const [rows, setRows] = useState([]);
// //   const [orgPct, setOrgPct] = useState("");
// //   const [pending, setPending] = useState({});
// //   const [staged, setStaged] = useState({});
// //   const [stagedReasons, setStagedReasons] = useState({});
// //   // UI-only state: org-level reason, per-row reasons and the "% for all" field.
// //   const [orgReason, setOrgReason] = useState("");
// //   const [rowReasons, setRowReasons] = useState({});
// //   const [allPct, setAllPct] = useState("");
// //   const [error, setError] = useState("");
// //   const [savingOrg, setSavingOrg] = useState(false);
// //   const [origSnap, setOrigSnap] = useState(() => readOriginalSnapshots());
// //   // Column menu state: filters / sort / wrap per column index.
// //   const [gridFilters, setGridFilters] = useState({});
// //   const [gridSort, setGridSort] = useState(null);
// //   const [gridWrap, setGridWrap] = useState({});
// //   const [colMenu, setColMenu] = useState(null);
// //   useEffect(() => {
// //     if (!colMenu) return undefined;
// //     const close = (event) => {
// //       if (
// //         event.target.closest?.("[data-bm-menu]") ||
// //         event.target.closest?.(".bm-dd")
// //       )
// //         return;
// //       setColMenu(null);
// //     };
// //     document.addEventListener("mousedown", close);
// //     return () => document.removeEventListener("mousedown", close);
// //   }, [colMenu]);
// //   const [history, setHistory] = useState({});
// //   const [auditState, setAuditState] = useState(() => readBudgetAudit());
// //   useEffect(() => {
// //     const refreshAudit = () => setAuditState(readBudgetAudit());
// //     refreshAudit();
// //     if (typeof window !== "undefined") {
// //       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
// //       window.addEventListener("storage", refreshAudit);
// //     }
// //     return () => {
// //       if (typeof window !== "undefined") {
// //         window.removeEventListener(
// //           "appraisal:budget-audit-updated",
// //           refreshAudit,
// //         );
// //         window.removeEventListener("storage", refreshAudit);
// //       }
// //     };
// //   }, []);
// //   const [overrides, setOverrides] = useState({});
// //   const [activeCycle, setActiveCycle] = useState(null);
// //   const [cycleLoading, setCycleLoading] = useState(true);
// //   const appraisalCycles = useMemo(
// //     () =>
// //       budgetMasterRows
// //         .map((row) => ({
// //           id: String(row.appraisal_cycle_id || ""),
// //           label: String(
// //             row.appraisal_cycle_name ||
// //               row.appraisal_cycle_id ||
// //               "Unknown cycle",
// //           ),
// //         }))
// //         .filter((cycle) => cycle.id),
// //     [budgetMasterRows],
// //   );
// //   const [selectedCycle, setSelectedCycle] = useState("");
// //   const selectedMaster =
// //     budgetMasterRows.find(
// //       (row) => String(row.appraisal_cycle_id) === String(selectedCycle),
// //     ) || null;

// //   // Re-read the backend whenever Budget Master is opened, not only when the app provider first mounts.
// //   useEffect(() => {
// //     reloadBudget();
// //   }, [reloadBudget]);

// //   useEffect(() => {
// //     let mounted = true;
// //     payrollCycleRequest("cycles")
// //       .then((cycles) => {
// //         if (!mounted) return;
// //         const active = (Array.isArray(cycles) ? cycles : []).find((cycle) => {
// //           const status = String(cycle.status ?? cycle.cycle_status ?? "")
// //             .trim()
// //             .toLowerCase();
// //           const archived = [true, 1, "true", "1", "yes"].includes(
// //             typeof cycle.archived === "string"
// //               ? cycle.archived.trim().toLowerCase()
// //               : cycle.archived,
// //           );
// //           return status === "active" && !archived && !cycle.hidden;
// //         });
// //         setActiveCycle(active || null);
// //       })
// //       .catch((cycleError) => {
// //         console.error("Failed to load active appraisal cycle:", cycleError);
// //         if (mounted) setActiveCycle(null);
// //       })
// //       .finally(() => {
// //         if (mounted) setCycleLoading(false);
// //       });
// //     return () => {
// //       mounted = false;
// //     };
// //   }, []);

// //   useEffect(() => {
// //     const refreshActiveCycle = () => {
// //       setActiveCycle(null);
// //       setSelectedCycle("");
// //       setCycleLoading(true);
// //       payrollCycleRequest("cycles")
// //         .then((cycles) => {
// //           const active = (Array.isArray(cycles) ? cycles : []).find((cycle) => {
// //             const status = String(cycle.status ?? cycle.cycle_status ?? "")
// //               .trim()
// //               .toLowerCase();
// //             const archived = [true, 1, "true", "1", "yes"].includes(
// //               typeof cycle.archived === "string"
// //                 ? cycle.archived.trim().toLowerCase()
// //                 : cycle.archived,
// //             );
// //             return status === "active" && !archived && !cycle.hidden;
// //           });
// //           setActiveCycle(active || null);
// //         })
// //         .catch(() => setActiveCycle(null))
// //         .finally(() => setCycleLoading(false));
// //     };
// //     if (typeof window !== "undefined") {
// //       window.addEventListener("appraisal:cycle-updated", refreshActiveCycle);
// //     }
// //     return () => {
// //       if (typeof window !== "undefined") {
// //         window.removeEventListener(
// //           "appraisal:cycle-updated",
// //           refreshActiveCycle,
// //         );
// //       }
// //     };
// //   }, []);
// //   useEffect(() => {
// //     if (cycleLoading) return;
// //     setSelectedCycle(activeCycle?.id ? String(activeCycle.id) : "");
// //   }, [activeCycle, cycleLoading]);

// //   useEffect(() => {
// //     const employeeCounts = new Map();
// //     const employeeBases = new Map();
// //     const countedEligibleEmployees = new Set();
// //     const ownerValues = new Map();
// //     const techOwnerByAlias = new Map();
// //     // Canonical Tech-Ed identity always comes from the Appraisal_Sheet-derived
// //     // roster returned by the API. Map the Employee_Master ROWID, employee ID,
// //     // display label and name to one stable employee-ID key.
// //     (Array.isArray(techEdOwners) ? techEdOwners : []).forEach((item) => {
// //       const label = String(item?.assignment || "").trim();
// //       const id = String(item?.employee_id || "").trim();
// //       const rowId = String(item?.row_id || item?.ROWID || "").trim();
// //       const key = normalizeOwnerKey(id || label);
// //       if (!key) return;
// //       // Resolve an ID-only Tech-Ed entry back to Employee_Master for display.
// //       const displayName =
// //         String(item?.name || "").trim() ||
// //         ownerName(label || id || rowId, employeeRows);
// //       ownerValues.set(key, displayName || label || id || rowId);
// //       [id, label, rowId, item?.name, displayName]
// //         .filter(Boolean)
// //         .forEach((alias) => {
// //           techOwnerByAlias.set(normalizeOwnerKey(alias), key);
// //         });
// //     });
// //     const resolveTechOwnerKey = (raw) => {
// //       const text = String(raw || "").trim();
// //       if (!text) return "";
// //       const pair = text.match(/^([a-z]*\\d+)\\s*-\\s*(.+)$/i);
// //       const candidates = [text, pair?.[1], pair?.[2]].filter(Boolean);
// //       for (const candidate of candidates) {
// //         const resolved = techOwnerByAlias.get(normalizeOwnerKey(candidate));
// //         if (resolved) return resolved;
// //       }
// //       return canonicalOwnerKey(text, employeeRows);
// //     };
// //     // Same rule as DashboardOverview: Active + Eligible rows, grouped by
// //     // the Appraisal Sheet Tech-Ed assignment.
// //     const dashboardCurrentCounts = new Map();
// //     dashboardRows.forEach((employee) => {
// //       if (
// //         String(employee.status || "")
// //           .trim()
// //           .toLowerCase() !== "active" ||
// //         String(employee.eligibility || "")
// //           .trim()
// //           .toLowerCase() !== "eligible"
// //       )
// //         return;
// //       const key = resolveTechOwnerKey(employee.appraiserTechED || "");
// //       if (key)
// //         dashboardCurrentCounts.set(
// //           key,
// //           (dashboardCurrentCounts.get(key) || 0) + 1,
// //         );
// //     });
// //     (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
// //       const assignedOwner = employee.appraiser_tech_ed_appraisal_sheet || "";
// //       const key = resolveTechOwnerKey(assignedOwner);
// //       if (!key) return;
// //       // Budget headcount follows appraisal eligibility, not the total Employee
// //       // Master roster. Keep status and eligibility independent when both exist.
// //       const eligibility = String(
// //         [
// //           employee.eligibility,
// //           employee.eligible_status,
// //           employee.eligibility_status,
// //           employee.eligible,
// //         ].find(
// //           (value) =>
// //             value !== null &&
// //             value !== undefined &&
// //             String(value).trim() !== "",
// //         ) ?? "",
// //       )
// //         .trim()
// //         .toLowerCase()
// //         .replace(/[ _-]+/g, "");
// //       // Budget headcount includes employees only when BOTH Employee Master
// //       // conditions are satisfied: Active status and Eligible eligibility.
// //       const status = String(
// //         employee.emp_status ??
// //           employee.status ??
// //           employee.employee_status ??
// //           "",
// //       )
// //         .trim()
// //         .toLowerCase();
// //       const isActive = status === "active";
// //       const isEligible = ["eligible", "yes", "true", "1"].includes(eligibility);
// //       const inAppraisalSheet =
// //         employee.in_appraisal_sheet === true ||
// //         String(employee.in_appraisal_sheet ?? "")
// //           .trim()
// //           .toLowerCase() === "true" ||
// //         String(employee.in_appraisal_sheet ?? "").trim() === "1";
// //       const eligible = isActive && isEligible && inAppraisalSheet;

// //       const employeeId = normalizeOwnerKey(
// //         employee.emp_id ||
// //           employee.employee_id ||
// //           employee.employeeId ||
// //           employee.employee_id_text ||
// //           "",
// //       );
// //       const employeeCountKey =
// //         key +
// //         "::" +
// //         (employeeId ||
// //           normalizeOwnerKey(
// //             employee.row_id || employee.ROWID || employee.id || "",
// //           ));
// //       if (eligible && !countedEligibleEmployees.has(employeeCountKey)) {
// //         employeeCounts.set(key, (employeeCounts.get(key) || 0) + 1);
// //         countedEligibleEmployees.add(employeeCountKey);
// //       }

// //       // Budget Master must use the prior-year expense base calculated by the
// //       // Budget Master API (previous base pay + previous hike/PB/RB/JB).
// //       // Do not rebuild it from current annual pay + allocated PB.
// //       const serverBase = employee.budget_base ?? employee.budgetBase;
// //       const hasServerBase =
// //         serverBase !== null &&
// //         serverBase !== undefined &&
// //         String(serverBase).trim() !== "";
// //       const base = hasServerBase
// //         ? amount(serverBase)
// //         : amount(
// //             employee.previous_year_base_pay ??
// //               employee.previousYearBasePay ??
// //               employee.last_year_base_pay ??
// //               employee.lastYearBasePay ??
// //               employee.previous_annual_base_pay,
// //           ) +
// //           amount(
// //             employee.previous_year_hike_amount ??
// //               employee.previousYearHikeAmount ??
// //               employee.previous_hike_amount ??
// //               employee.last_year_hike_amount,
// //           ) +
// //           amount(
// //             employee.previous_year_performance_bonus ??
// //               employee.previous_year_pb ??
// //               employee.previous_pb ??
// //               employee.pb_to_be_paid ??
// //               employee.pbToBePaid,
// //           ) +
// //           amount(
// //             employee.previous_year_retention_bonus ??
// //               employee.previous_year_rb ??
// //               employee.previous_rb ??
// //               employee.rb_to_be_paid ??
// //               employee.rbToBePaid,
// //           ) +
// //           amount(
// //             employee.previous_year_joining_bonus ??
// //               employee.previous_year_jb ??
// //               employee.previous_joining_bonus ??
// //               employee.joining_bonus_previous_year,
// //           );
// //       // Only eligible, active employees contribute to fallback team bases.
// //       if (eligible)
// //         employeeBases.set(key, (employeeBases.get(key) || 0) + base);
// //     });

// //     const nextRows = [];
// //     const seenOwners = new Set();
// //     (Array.isArray(budgetDistributionRows) ? budgetDistributionRows : [])
// //       .filter(
// //         (row) =>
// //           Boolean(selectedCycle) &&
// //           String(row.appraisal_cycle_id) === String(selectedCycle),
// //       )
// //       .forEach((row) => {
// //         const owner = row.appraiser_tech_ed_id || "";
// //         const key = resolveTechOwnerKey(owner);
// //         if (!key || !ownerValues.has(key)) return;
// //         // Multiple legacy records may point to the same Tech-Ed using ROWID,
// //         // employee ID, or label. Keep one display row per canonical roster key.
// //         if (seenOwners.has(key)) {
// //           const existing = nextRows.find((item) => item.canonicalKey === key);
// //           if (existing) {
// //             existing.pct = amount(row.percentage);
// //             existing.base =
// //               row.budget_base !== null &&
// //               row.budget_base !== undefined &&
// //               String(row.budget_base).trim() !== ""
// //                 ? amount(row.budget_base)
// //                 : existing.base;
// //             existing.pctSet =
// //               row.percentage !== null &&
// //               row.percentage !== undefined &&
// //               String(row.percentage).trim() !== "";
// //             Object.assign(
// //               existing,
// //               deriveRowBudgets(
// //                 existing.base,
// //                 existing.pct,
// //                 existing.pctSet,
// //                 amount(row.calculated_budget),
// //               ),
// //             );
// //             const currentCountValue = dashboardCurrentCounts.get(key) || 0;
// //             const liveCount =
// //               currentCountValue !== null &&
// //               currentCountValue !== undefined &&
// //               String(currentCountValue).trim() !== ""
// //                 ? amount(currentCountValue)
// //                 : employeeCounts.get(key) || 0;
// //             const originalCountValue = row.original_headcount;
// //             const savedCount = origSnap[selectedCycle]?.teCount?.[key];
// //             const legacyCount = row.headcount;
// //             const hasApiCount =
// //               originalCountValue !== null &&
// //               originalCountValue !== undefined &&
// //               String(originalCountValue).trim() !== "" &&
// //               (amount(originalCountValue) > 0 || liveCount === 0);
// //             const hasLegacyCount =
// //               legacyCount !== null &&
// //               legacyCount !== undefined &&
// //               String(legacyCount).trim() !== "" &&
// //               Number(legacyCount) > 0;
// //             const hasLocalCount =
// //               savedCount !== null &&
// //               savedCount !== undefined &&
// //               Number.isFinite(Number(savedCount)) &&
// //               (Number(savedCount) > 0 || liveCount === 0);
// //             // If a previous bad frontend snapshot stored today's live count,
// //             // recover the older baseline from the legacy headcount field.
// //             const localLooksLikeLive =
// //               hasLocalCount && Number(savedCount) === liveCount;
// //             const useLegacyMigration =
// //               !hasApiCount &&
// //               hasLegacyCount &&
// //               (!hasLocalCount || localLooksLikeLive) &&
// //               Number(legacyCount) !== liveCount;
// //             existing.team0 = useLegacyMigration
// //               ? amount(legacyCount)
// //               : hasLocalCount
// //                 ? amount(savedCount)
// //                 : hasApiCount
// //                   ? amount(originalCountValue)
// //                   : existing.originalCountIsSet
// //                     ? existing.team0
// //                     : existing.team0 > 0
// //                       ? existing.team0
// //                       : 0;
// //             existing.originalCountIsSet = Boolean(
// //               existing.originalCountIsSet ||
// //               hasApiCount ||
// //               hasLegacyCount ||
// //               hasLocalCount,
// //             );
// //             existing.originalCountNeedsMigration = useLegacyMigration;
// //             existing.team = liveCount;
// //             existing.id = row.id || existing.id;
// //           }
// //           return;
// //         }
// //         const calculated = amount(row.calculated_budget);
// //         const assignedCount = employeeCounts.get(key) || 0;
// //         // Current Count always follows the live Appraisal Sheet roster.
// //         const currentCountValue = dashboardCurrentCounts.get(key) || 0;
// //         const currentCount =
// //           currentCountValue !== null &&
// //           currentCountValue !== undefined &&
// //           String(currentCountValue).trim() !== ""
// //             ? amount(currentCountValue)
// //             : assignedCount;
// //         const originalCountValue = row.original_headcount;
// //         const savedCount = origSnap[selectedCycle]?.teCount?.[key];
// //         const legacyCount = row.headcount;
// //         const hasApiCount =
// //           originalCountValue !== null &&
// //           originalCountValue !== undefined &&
// //           String(originalCountValue).trim() !== "" &&
// //           (amount(originalCountValue) > 0 || currentCount === 0);
// //         const hasLegacyCount =
// //           legacyCount !== null &&
// //           legacyCount !== undefined &&
// //           String(legacyCount).trim() !== "" &&
// //           Number(legacyCount) > 0;
// //         const hasLocalCount =
// //           savedCount !== null &&
// //           savedCount !== undefined &&
// //           Number.isFinite(Number(savedCount)) &&
// //           (Number(savedCount) > 0 || currentCount === 0);
// //         const localLooksLikeLive =
// //           hasLocalCount && Number(savedCount) === currentCount;
// //         const useLegacyMigration =
// //           !hasApiCount &&
// //           hasLegacyCount &&
// //           (!hasLocalCount || localLooksLikeLive) &&
// //           Number(legacyCount) !== currentCount;
// //         const originalCountIsSet =
// //           hasApiCount || hasLegacyCount || hasLocalCount;
// //         const originalCount = useLegacyMigration
// //           ? amount(legacyCount)
// //           : hasLocalCount
// //             ? amount(savedCount)
// //             : hasApiCount
// //               ? amount(originalCountValue)
// //               : // Nothing saved anywhere yet: the baseline is the roster at first
// //                 // allocation. Seed it once from today's count; the snapshot effect
// //                 // below then freezes it, so later changes move Current Count only.
// //                 row.percentage !== null &&
// //                   row.percentage !== undefined &&
// //                   String(row.percentage).trim() !== ""
// //                 ? currentCount
// //                 : 0;
// //         const storedBase =
// //           row.budget_base !== null &&
// //           row.budget_base !== undefined &&
// //           String(row.budget_base).trim() !== ""
// //             ? amount(row.budget_base)
// //             : null;
// //         const rowPctSet =
// //           row.percentage !== null &&
// //           row.percentage !== undefined &&
// //           String(row.percentage).trim() !== "";
// //         const rowBase =
// //           storedBase !== null
// //             ? storedBase
// //             : employeeBases.get(key) ||
// //               (Number(row.percentage)
// //                 ? (calculated * 100) / Number(row.percentage)
// //                 : calculated);
// //         nextRows.push({
// //           id: row.id || "tech-ed-" + key,
// //           canonicalKey: key,
// //           name: ownerValues.get(key) || ownerName(owner, employeeRows),
// //           pct: amount(row.percentage),
// //           pctSet:
// //             row.percentage !== null &&
// //             row.percentage !== undefined &&
// //             String(row.percentage).trim() !== "",
// //           // budgetmasterapi calculates this base from the cycle's eligible roster;
// //           // prefer it over the all-employee API roster to avoid inflating Org Base.
// //           base: rowBase,
// //           ...deriveRowBudgets(
// //             rowBase,
// //             amount(row.percentage),
// //             rowPctSet,
// //             calculated,
// //           ),
// //           team0: originalCount,
// //           team: currentCount,
// //           originalCountIsSet,
// //           originalCountNeedsMigration: useLegacyMigration,
// //           lastChanged: "—",
// //         });
// //         seenOwners.add(key);
// //       });

// //     // Appraisal Sheet is the source of truth for the Tech-ED assignments.
// //     // Include every assigned Tech-ED even if no Budget_Distribution row exists yet.
// //     ownerValues.forEach((owner, key) => {
// //       if (seenOwners.has(key)) return;
// //       const label = ownerName(owner, employeeRows);
// //       nextRows.push({
// //         id: "tech-ed-" + key,
// //         canonicalKey: key,
// //         name: label,
// //         pct: amount(selectedMaster?.budget_percentage),
// //         pctSet: false,
// //         base: employeeBases.get(key) || 0,
// //         original: selectedMaster?.budget_percentage_is_set
// //           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
// //           : 0,
// //         updated: selectedMaster?.budget_percentage_is_set
// //           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
// //           : 0,
// //         // This is only a provisional row; Original Count must come from the
// //         // backend's first saved allocation snapshot, not today's live count.
// //         team0: 0,
// //         team: dashboardCurrentCounts.get(key) || 0,
// //         originalCountIsSet: false,
// //         lastChanged: "—",
// //       });
// //       seenOwners.add(key);
// //     });

// //     nextRows.sort((a, b) => a.name.localeCompare(b.name));
// //     setRows(nextRows);
// //     if (selectedMaster?.budget_percentage_is_set) {
// //       setOrgPct(String(Number(selectedMaster.budget_percentage)));
// //     } else {
// //       setOrgPct("");
// //     }
// //   }, [
// //     budgetDistributionRows,
// //     budgetMasterRows,
// //     employeeRows,
// //     techEdOwners,
// //     dashboardRows,
// //     selectedCycle,
// //     selectedMaster?.budget_percentage,
// //     origSnap,
// //   ]);

// //   // budgetmasterapi calculates this cycle's Org Base from the explicit
// //   // Eligibility_List decisions. Prefer that authoritative total over the full
// //   // employee roster or a roll-up that could omit eligible employees without a
// //   // Tech-Ed assignment. Fall back to unique Tech-Ed bases only if absent.
// //   const orgBaseFromRoster = useMemo(() => {
// //     const savedBase = selectedMaster?.org_budget_base;
// //     if (
// //       savedBase !== null &&
// //       savedBase !== undefined &&
// //       String(savedBase).trim() !== ""
// //     ) {
// //       return amount(savedBase);
// //     }
// //     return rows.reduce((sum, row) => sum + amount(row.base), 0);
// //   }, [selectedMaster?.org_budget_base, rows]);

// //   const total = useMemo(
// //     () =>
// //       rows.reduce(
// //         (s, r) => ({
// //           base: s.base + r.base,
// //           original: s.original + r.original,
// //           updated: s.updated + r.updated,
// //           team0: s.team0 + r.team0,
// //           team: s.team + r.team,
// //         }),
// //         { base: 0, original: 0, updated: 0, team0: 0, team: 0 },
// //       ),
// //     [rows],
// //   );

// //   // The API handles legacy schemas. Never substitute a live/current count.
// //   const orgOriginalCountValue = selectedMaster?.original_headcount;
// //   const orgCurrentCountValue =
// //     selectedMaster?.current_headcount !== null &&
// //     selectedMaster?.current_headcount !== undefined &&
// //     String(selectedMaster.current_headcount).trim() !== ""
// //       ? selectedMaster.current_headcount
// //       : total.team;
// //   const orgRosterCurrentCount = useMemo(() => {
// //     const ids = new Set();
// //     (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
// //       const inSheet =
// //         employee.in_appraisal_sheet === true ||
// //         String(employee.in_appraisal_sheet ?? "")
// //           .trim()
// //           .toLowerCase() === "true" ||
// //         String(employee.in_appraisal_sheet ?? "").trim() === "1";
// //       const status = String(
// //         employee.emp_status ??
// //           employee.status ??
// //           employee.employee_status ??
// //           "",
// //       )
// //         .trim()
// //         .toLowerCase();
// //       const eligibility = String(
// //         [
// //           employee.eligibility,
// //           employee.eligible_status,
// //           employee.eligibility_status,
// //           employee.eligible,
// //         ].find(
// //           (value) =>
// //             value !== null &&
// //             value !== undefined &&
// //             String(value).trim() !== "",
// //         ) ?? "",
// //       )
// //         .trim()
// //         .toLowerCase()
// //         .replace(/[ _-]+/g, "");
// //       if (
// //         !inSheet ||
// //         status !== "active" ||
// //         !["eligible", "yes", "true", "1"].includes(eligibility)
// //       )
// //         return;
// //       const id = normalizeOwnerKey(
// //         employee.emp_id ||
// //           employee.employee_id ||
// //           employee.employeeId ||
// //           employee.employee_id_text ||
// //           "",
// //       );
// //       if (id) ids.add(id);
// //     });
// //     return ids.size;
// //   }, [employeeRows]);
// //   const localOrgOriginalCount = origSnap[selectedCycle]?.orgCount;
// //   const orgOriginalCount =
// //     localOrgOriginalCount !== null &&
// //     localOrgOriginalCount !== undefined &&
// //     Number.isFinite(Number(localOrgOriginalCount))
// //       ? amount(localOrgOriginalCount)
// //       : orgOriginalCountValue !== null &&
// //           orgOriginalCountValue !== undefined &&
// //           String(orgOriginalCountValue).trim() !== ""
// //         ? amount(orgOriginalCountValue)
// //         : total.team0;
// //   const orgCurrentCount =
// //     orgCurrentCountValue !== null &&
// //     orgCurrentCountValue !== undefined &&
// //     String(orgCurrentCountValue).trim() !== ""
// //       ? amount(orgCurrentCountValue)
// //       : employeeRows.length
// //         ? orgRosterCurrentCount
// //         : amount(total.team);

// //   // Saved Tech-Ed percentages remain independent of future Org % changes.
// //   const previewPct = (row) => {
// //     if (Object.prototype.hasOwnProperty.call(pending, row.name))
// //       return Number(pending[row.name]);
// //     if (Object.prototype.hasOwnProperty.call(staged, row.name))
// //       return Number(staged[row.name]);
// //     // An unset Tech-Ed percentage inherits the Org % on first allocation.
// //     if (!row.pctSet)
// //       return orgPct !== ""
// //         ? amount(orgPct)
// //         : amount(selectedMaster?.budget_percentage);
// //     return amount(row.pct);
// //   };

// //   const previewBudget = (row) => bud(row.base, previewPct(row));
// //   // The API exposes org_budget_base as the LIVE eligible prior-cycle CTC sum.
// //   // calculated_budget is the original budget captured on the first applied Org %;
// //   // do not invalidate that snapshot just because payroll/eligibility changed later.
// //   const savedOrgOriginal = snapshotBudget(
// //     selectedMaster?.calculated_budget,
// //     orgBaseFromRoster,
// //   );
// //   const orgApplied = Boolean(selectedMaster?.budget_percentage_is_set);
// //   const savedOrgPct = amount(selectedMaster?.budget_percentage);
// //   const orgBase = orgBaseFromRoster;
// //   const effectiveOrgPct = orgPct === "" ? savedOrgPct : amount(orgPct);
// //   const orgPctEntered = orgApplied || orgPct !== "";
// //   // Org budget = org base x Org % / 100.
// //   const previewOrgBudget = orgPctEntered ? bud(orgBase, effectiveOrgPct) : 0;
// //   const savedOrgUpdated = orgApplied ? bud(orgBase, savedOrgPct) : 0;
// //   // Original = snapshot from the first applied Org %.
// //   const hasValidOrgSnapshot = orgApplied && savedOrgOriginal > 0;
// //   const derivedOrgOriginal = hasValidOrgSnapshot
// //     ? savedOrgOriginal
// //     : orgApplied
// //       ? savedOrgUpdated
// //       : previewOrgBudget;
// //   // First-marked budgets kept in this browser win over server recalculations.
// //   const cycleSnap = origSnap[selectedCycle] || {};
// //   const originalOrgBudget =
// //     orgApplied && cycleSnap.org > 0 ? cycleSnap.org : derivedOrgOriginal;
// //   const rowOriginal = (row) => {
// //     const kept = cycleSnap.te && cycleSnap.te[row.canonicalKey];
// //     return kept > 0 ? kept : row.original;
// //   };
// //   // Capture anything not yet kept (first time it is seen with a % applied).
// //   useEffect(() => {
// //     if (!selectedCycle || !orgApplied) return;
// //     const current = origSnap[selectedCycle] || {};
// //     const next = {
// //       org: current.org,
// //       te: { ...(current.te || {}) },
// //       orgCount: current.orgCount,
// //       teCount: { ...(current.teCount || {}) },
// //     };
// //     let changed = false;
// //     if (!(next.org > 0) && derivedOrgOriginal > 0) {
// //       next.org = derivedOrgOriginal;
// //       changed = true;
// //     }
// //     // Org Original Count: freeze once (stored baseline, else today's count).
// //     const orgSeed =
// //       amount(selectedMaster?.original_headcount) > 0
// //         ? amount(selectedMaster?.original_headcount)
// //         : amount(orgCurrentCount);
// //     if (!(Number(next.orgCount) > 0) && orgSeed > 0) {
// //       next.orgCount = orgSeed;
// //       changed = true;
// //     }
// //     rows.forEach((row) => {
// //       if (row.pctSet && !(next.te[row.canonicalKey] > 0) && row.original > 0) {
// //         next.te[row.canonicalKey] = row.original;
// //         changed = true;
// //       }
// //       // Count snapshots are frontend-only and captured once after the first
// //       // allocation. Later roster/delegation changes update Current Count only.
// //       // Migrate only a known baseline. Never seed Original Count from the
// //       // live team size on page load; that caused 202 -> 512 to become 512 -> 512.
// //       const hasStoredCount =
// //         Number.isFinite(Number(next.teCount[row.canonicalKey])) &&
// //         next.teCount[row.canonicalKey] !== null &&
// //         next.teCount[row.canonicalKey] !== undefined &&
// //         (Number(next.teCount[row.canonicalKey]) > 0 || row.team === 0);
// //       if (
// //         row.pctSet &&
// //         row.team0 > 0 &&
// //         (row.originalCountNeedsMigration || !hasStoredCount)
// //       ) {
// //         next.teCount[row.canonicalKey] = amount(row.team0);
// //         changed = true;
// //       }
// //     });
// //     if (changed) {
// //       const all = { ...origSnap, [selectedCycle]: next };
// //       setOrigSnap(all);
// //       writeOriginalSnapshots(all);
// //     }
// //   }, [
// //     selectedCycle,
// //     orgApplied,
// //     derivedOrgOriginal,
// //     rows,
// //     orgCurrentCount,
// //     origSnap,
// //   ]);
// //   const orgPending =
// //     orgPct !== "" &&
// //     !!selectedMaster &&
// //     amount(orgPct) !== Number(selectedMaster.budget_percentage || 0);
// //   const draftCount = rows.filter(
// //     (row) =>
// //       Object.prototype.hasOwnProperty.call(pending, row.name) &&
// //       Number(pending[row.name]) !== Number(staged[row.name] ?? row.pct),
// //   ).length;
// //   const stagedCount = rows.filter(
// //     (row) =>
// //       Object.prototype.hasOwnProperty.call(staged, row.name) &&
// //       Number(staged[row.name]) !== Number(row.pct),
// //   ).length;
// //   const pendingCount = draftCount + (orgPending ? 1 : 0);
// //   const previewTotal = rows.reduce((s, r) => s + previewBudget(r), 0);

// //   async function applyOrgPercentage() {
// //     const org = Number(orgPct);
// //     const cycleId = String(
// //       selectedCycle ||
// //         activeCycle?.id ||
// //         activeCycle?.appraisal_cycle_id ||
// //         activeCycle?.ROWID ||
// //         "",
// //     ).trim();
// //     if (!cycleId) {
// //       setError("Select an appraisal cycle before applying the Org %.");
// //       return;
// //     }
// //     if (!Number.isFinite(org) || org < 0 || org > 100) {
// //       setError("Enter a valid Org % between 0 and 100.");
// //       return;
// //     }
// //     if (orgApplied && org === savedOrgPct) {
// //       setError("Org % is unchanged. Enter a different % to apply.");
// //       return;
// //     }
// //     if (draftCount || stagedCount) {
// //       setError(
// //         "Apply, publish, or discard Tech-ED edits before changing the organization percentage.",
// //       );
// //       return;
// //     }
// //     setSavingOrg(true);
// //     setError("");
// //     const orgBase = orgBaseFromRoster;
// //     const originalBudget =
// //       orgApplied && cycleSnap.org > 0
// //         ? cycleSnap.org
// //         : hasValidOrgSnapshot
// //           ? savedOrgOriginal
// //           : bud(orgBase, org);
// //     const updatedBudget = bud(orgBase, org);
// //     const previousOrgPct = amount(selectedMaster?.budget_percentage);
// //     // "Before" = the Org budget currently in force (base x last saved %), not the
// //     // figure stored by the server, which may still use the older formula.
// //     const previousOrgBudget = orgApplied ? savedOrgUpdated : 0;
// //     const actor = String(
// //       currentUser.name || currentUser.email || "Unknown user",
// //     );
// //     const reason =
// //       String(orgReason || "").trim() || "Org budget percentage updated";
// //     try {
// //       await updateBudget(
// //         selectedMaster?.id || "",
// //         {
// //           appraisal_cycle_id: cycleId,
// //           budget_percentage: org,
// //           org_budget_base: orgBase,
// //           calculated_budget: originalBudget,
// //           applied_budget: updatedBudget,
// //           budget_utilized: amount(selectedMaster?.budget_utilized),
// //         },
// //         "master",
// //         false,
// //       );
// //       recordBudgetAudit("org", [
// //         {
// //           date: new Date().toISOString().slice(0, 10),
// //           time: new Date().toLocaleTimeString(),
// //           owner: "Org",
// //           from: orgApplied ? previousOrgPct : null,
// //           to: org,
// //           before: orgApplied ? previousOrgBudget : null,
// //           after: updatedBudget,
// //           by: actor,
// //           reason,
// //           cycleId,
// //         },
// //       ]);

// //       // Update inherited Tech-Ed rows only. A separately configured override must
// //       // remain untouched when HR changes the organization default.
// //       const inheritedRows = rows.filter(
// //         (row) =>
// //           !row.pctSet || Math.abs(amount(row.pct) - previousOrgPct) < 0.0001,
// //       );
// //       await Promise.all(
// //         inheritedRows.map((row) =>
// //           updateBudget(
// //             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
// //             {
// //               appraisal_cycle_id: cycleId,
// //               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
// //                 .trim()
// //                 .split(/\s+-\s+/)[0]
// //                 .slice(0, 20),
// //               percentage: org,
// //               budget_base: row.base,
// //               calculated_budget: rowOriginal(row) || bud(row.base, org),
// //               applied_budget: bud(row.base, org),
// //             },
// //             "distribution",
// //             false,
// //           ),
// //         ),
// //       );
// //       await reloadBudget();
// //       setOrgReason("");
// //     } catch (saveError) {
// //       setError(
// //         saveError.message || "Org % and appraisal cycle could not be saved.",
// //       );
// //     } finally {
// //       setSavingOrg(false);
// //     }
// //   }

// //   function setRowPct(name, value) {
// //     setPending((p) => ({ ...p, [name]: value }));
// //   }

// //   // "% for all": drive every Tech-Ed row's pending percentage from one field.
// //   // Rows that already sit at that percentage are left alone.
// //   function applyPctToAll(value) {
// //     setAllPct(value);
// //     if (value === "") {
// //       setPending({});
// //       return;
// //     }
// //     const next = {};
// //     rows.forEach((row) => {
// //       if (Number(value) !== Number(staged[row.name] ?? row.pct))
// //         next[row.name] = value;
// //     });
// //     setPending(next);
// //   }

// //   function resetRow(name) {
// //     const value = orgPct;
// //     const row = rows.find((r) => r.name === name);
// //     if (Number(value) === row?.pct) {
// //       setPending((p) => {
// //         const n = { ...p };
// //         delete n[name];
// //         return n;
// //       });
// //       setOverrides((o) => {
// //         const n = { ...o };
// //         delete n[name];
// //         return n;
// //       });
// //     } else {
// //       setPending((p) => ({ ...p, [name]: value }));
// //     }
// //   }

// //   function discard() {
// //     setPending({});
// //     setStaged({});
// //     setStagedReasons({});
// //     setRowReasons({});
// //     setAllPct("");
// //     setError("");
// //   }

// //   // apply()          -> "Apply all": stage every pending Tech-Ed edit.
// //   // apply("<name>")  -> row "Update": stage just that Tech-Ed's edit.
// //   async function apply(onlyName) {
// //     const target = typeof onlyName === "string" ? onlyName : null;
// //     if (
// //       !draftCount ||
// //       (target && !Object.prototype.hasOwnProperty.call(pending, target))
// //     ) {
// //       setError(
// //         "Make a Tech-ED percentage change before selecting Apply changes.",
// //       );
// //       return;
// //     }
// //     const invalid = rows.find((row) => {
// //       const value = previewPct(row);
// //       return !Number.isFinite(value) || value < 0 || value > 100;
// //     });
// //     if (invalid) {
// //       setError(
// //         "Not applied. " +
// //           invalid.name +
// //           ": enter a valid percentage between 0 and 100.",
// //       );
// //       return;
// //     }

// //     const org =
// //       orgPct !== ""
// //         ? amount(orgPct)
// //         : amount(selectedMaster?.budget_percentage);
// //     const available = bud(orgBaseFromRoster, org);
// //     if (previewTotal > available + 0.5) {
// //       setError(
// //         "Not applied. Tech-ED Updated Budgets total " +
// //           money(previewTotal) +
// //           ", which exceeds the Org Updated Budget of " +
// //           money(available) +
// //           ". Reduce one or more Tech-ED percentages.",
// //       );
// //       return;
// //     }

// //     const updates = rows.filter(
// //       (row) =>
// //         Object.prototype.hasOwnProperty.call(pending, row.name) &&
// //         (!target || row.name === target),
// //     );
// //     const reasonFor = (row) =>
// //       String(rowReasons[row.name] || "").trim() ||
// //       (Number(pending[row.name]) === org ? "Reset to org %" : "Override");
// //     setStaged((previous) => {
// //       const next = { ...previous };
// //       updates.forEach((row) => {
// //         next[row.name] = Number(pending[row.name]);
// //       });
// //       return next;
// //     });
// //     setStagedReasons((previous) => {
// //       const next = { ...previous };
// //       updates.forEach((row) => {
// //         next[row.name] = reasonFor(row);
// //       });
// //       return next;
// //     });
// //     setPending((previous) => {
// //       if (!target) return {};
// //       const next = { ...previous };
// //       delete next[target];
// //       return next;
// //     });
// //     setRowReasons((previous) => {
// //       if (!target) return {};
// //       const next = { ...previous };
// //       delete next[target];
// //       return next;
// //     });
// //     if (!target) setAllPct("");
// //     setError("");
// //     // Apply is intentionally a staging step; the database changes only on Publish.
// //     // Reload server data after Apply as requested, without dropping the staged preview.
// //     await reloadBudget();
// //   }

// //   // publishChanges()          -> "Publish all": publish every staged Tech-Ed edit.
// //   // publishChanges("<name>")  -> row "Publish": publish just that Tech-Ed's edit.
// //   async function publishChanges(onlyName) {
// //     const target = typeof onlyName === "string" ? onlyName : null;
// //     if (!stagedCount) {
// //       setError("Apply at least one percentage change before publishing.");
// //       return;
// //     }
// //     if (
// //       target
// //         ? Object.prototype.hasOwnProperty.call(pending, target)
// //         : draftCount
// //     ) {
// //       setError("Apply pending edits before publishing staged changes.");
// //       return;
// //     }
// //     const cycleId = String(
// //       selectedCycle ||
// //         activeCycle?.id ||
// //         activeCycle?.appraisal_cycle_id ||
// //         activeCycle?.ROWID ||
// //         "",
// //     ).trim();
// //     if (!cycleId) {
// //       setError("Select an appraisal cycle before publishing budget changes.");
// //       return;
// //     }
// //     setSavingOrg(true);
// //     setError("");
// //     try {
// //       const toPublish = rows.filter(
// //         (row) =>
// //           Object.prototype.hasOwnProperty.call(staged, row.name) &&
// //           (!target || row.name === target),
// //       );
// //       const actor = String(
// //         currentUser.name || currentUser.email || "Unknown user",
// //       );
// //       const publishedAt = new Date();
// //       await Promise.all(
// //         toPublish.map((row) => {
// //           const pct = Number(staged[row.name]);
// //           const budget = bud(row.base, pct);
// //           return updateBudget(
// //             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
// //             {
// //               appraisal_cycle_id: cycleId,
// //               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
// //                 .trim()
// //                 .split(/\\s+-\\s+/)[0]
// //                 .slice(0, 20),
// //               percentage: pct,
// //               budget_base: row.base,
// //               calculated_budget: String(row.id || "").startsWith("tech-ed-")
// //                 ? budget
// //                 : rowOriginal(row) || budget,
// //               applied_budget: budget,
// //               change_reason:
// //                 stagedReasons[row.name] || "Budget percentage published",
// //             },
// //             "distribution",
// //             false,
// //           );
// //         }),
// //       );
// //       recordBudgetAudit(
// //         "techEd",
// //         toPublish.map((row) => {
// //           const pct = Number(staged[row.name]);
// //           return {
// //             date: publishedAt.toISOString().slice(0, 10),
// //             time: publishedAt.toLocaleTimeString(),
// //             owner: row.name,
// //             // First % for this Tech ED has no "old" value.
// //             from: row.pctSet ? amount(row.pct) : null,
// //             to: pct,
// //             before: row.pctSet ? bud(row.base, row.pct) : null,
// //             after: bud(row.base, pct),
// //             by: actor,
// //             reason: stagedReasons[row.name] || "Budget percentage published",
// //             cycleId,
// //           };
// //         }),
// //       );
// //       await reloadBudget();
// //       setOverrides((previous) => {
// //         const next = { ...previous };
// //         toPublish.forEach((row) => {
// //           if (
// //             Number(staged[row.name]) ===
// //             amount(orgPct !== "" ? orgPct : selectedMaster?.budget_percentage)
// //           )
// //             delete next[row.name];
// //           else next[row.name] = true;
// //         });
// //         return next;
// //       });
// //       if (target) {
// //         setStaged((previous) => {
// //           const next = { ...previous };
// //           delete next[target];
// //           return next;
// //         });
// //         setStagedReasons((previous) => {
// //           const next = { ...previous };
// //           delete next[target];
// //           return next;
// //         });
// //       } else {
// //         setStaged({});
// //         setStagedReasons({});
// //         setPending({});
// //         setRowReasons({});
// //         setAllPct("");
// //       }
// //       setError("");
// //     } catch (saveError) {
// //       setError(saveError.message || "Budget changes could not be published.");
// //     } finally {
// //       setSavingOrg(false);
// //     }
// //   }

// //   // Updated = the saved Org budget; a pending Org % shows as "After pending".
// //   const displayedOrgUpdated = savedOrgUpdated;
// //   // Text shown in each filterable column (used by the column menu).
// //   const cellText = (row, col) => {
// //     switch (col) {
// //       case 0:
// //         return String(row.name || "");
// //       case 1:
// //         return money(row.base);
// //       case 2:
// //         return String(previewPct(row));
// //       case 3:
// //         return money(previewBudget(row));
// //       case 4:
// //         return money(rowOriginal(row));
// //       case 5:
// //         return money(row.updated);
// //       case 6:
// //         return String(row.team0);
// //       case 7:
// //         return String(row.team);
// //       default:
// //         return "";
// //     }
// //   };
// //   const visibleRows = (() => {
// //     const filterEntries = Object.entries(gridFilters);
// //     let list = rows.filter((row) =>
// //       filterEntries.every(([col, f]) =>
// //         passesColumnFilter(f, cellText(row, Number(col))),
// //       ),
// //     );
// //     if (gridSort) {
// //       list = [...list].sort(
// //         (a, b) =>
// //           compareCells(cellText(a, gridSort.c), cellText(b, gridSort.c)) *
// //           gridSort.d,
// //       );
// //     }
// //     return list;
// //   })();
// //   const visibleTotal = visibleRows.reduce(
// //     (s2, r) => ({
// //       base: s2.base + r.base,
// //       budget: s2.budget + previewBudget(r),
// //       original: s2.original + rowOriginal(r),
// //       updated: s2.updated + r.updated,
// //       team0: s2.team0 + r.team0,
// //       team: s2.team + r.team,
// //     }),
// //     { base: 0, budget: 0, original: 0, updated: 0, team0: 0, team: 0 },
// //   );
// //   function openColMenu(event, col) {
// //     const rect = event.currentTarget.getBoundingClientRect();
// //     setColMenu((current) =>
// //       current && current.c === col
// //         ? null
// //         : {
// //             c: col,
// //             rect: { left: rect.left, bottom: rect.bottom },
// //             values: [...new Set(rows.map((row) => cellText(row, col)))].sort(
// //               compareCells,
// //             ),
// //           },
// //     );
// //   }

// //   const wrapStyle = (col) =>
// //     gridWrap[col] === false
// //       ? { whiteSpace: "nowrap" }
// //       : { whiteSpace: "normal" };
// //   const displayedUtilized = amount(
// //     selectedMaster?.budget_utilized ?? selectedMaster?.total_utilization,
// //   );
// //   // Allotted = Tech ED budgets already applied (saved or applied-not-published).
// //   const appliedTotal = rows.reduce((sum, row) => {
// //     const appliedPct = Object.prototype.hasOwnProperty.call(staged, row.name)
// //       ? Number(staged[row.name])
// //       : row.pctSet
// //         ? amount(row.pct)
// //         : 0;
// //     return sum + bud(row.base, appliedPct);
// //   }, 0);
// //   const availableAfterAllocation =
// //     (orgPending ? previewOrgBudget : displayedOrgUpdated) - previewTotal;

// //   // Presentation-only flags. The Tech-Ed list is shown once an Org % has been saved.
// //   const cycleLabel = cycleLoading
// //     ? "Loading…"
// //     : activeCycle?.name ||
// //       selectedMaster?.appraisal_cycle_name ||
// //       "No active cycle";

// //   const notPublishedCount = rows.filter((row) => !row.pctSet).length;
// //   const stripMessage = orgPending
// //     ? "Org % change not applied yet (use Apply org %)"
// //     : draftCount
// //       ? draftCount + " pending change" + (draftCount > 1 ? "s" : "")
// //       : "No pending changes";

// //   return (
// //     <div className="bm-root">
// //       <style>{BUDGET_MASTER_CSS}</style>
// //       <div className="bm-sheet">
// //         {budgetError || budgetWarning ? (
// //           <div role="alert" className="bm-alert bm-alert-warning">
// //             {budgetError ? (
// //               <div>
// //                 <b>Budget data could not be loaded:</b> {budgetError}
// //               </div>
// //             ) : null}
// //             {budgetWarning ? (
// //               <div>
// //                 <b>Budget base:</b> {budgetWarning}
// //               </div>
// //             ) : null}
// //           </div>
// //         ) : null}
// //         {error ? (
// //           <div role="alert" className="bm-alert bm-alert-error">
// //             <span>{error}</span>
// //             <button type="button" onClick={() => setError("")}>
// //               Dismiss ×
// //             </button>
// //           </div>
// //         ) : null}

// //         <div className="bm-pans">
// //           <div className="bm-pan">
// //             <div className="bm-pan-head">
// //               <b>Org Budget</b>
// //               <span className="bm-mut">
// //                 Cycle: <b>{cycleLabel}</b>
// //               </span>
// //             </div>
// //             <div className="bm-pan-row">
// //               <label>
// //                 <small>Org %</small>
// //                 <input
// //                   className={"bm-pin bm-pin-big" + (orgPending ? " ed" : "")}
// //                   type="number"
// //                   min="0"
// //                   max="100"
// //                   step="0.1"
// //                   placeholder="0.00"
// //                   value={orgPct}
// //                   disabled={!canConfig || savingOrg}
// //                   onFocus={selectOnFocus}
// //                   onChange={(e) => setOrgPct(e.target.value)}
// //                   aria-label="Organization budget percentage"
// //                 />
// //               </label>
// //               <label className="bm-grow">
// //                 <small>Reason</small>
// //                 <input
// //                   className="bm-txt"
// //                   type="text"
// //                   placeholder="Reason"
// //                   value={orgReason}
// //                   disabled={!canConfig || savingOrg}
// //                   onChange={(e) => setOrgReason(e.target.value)}
// //                   aria-label="Reason for organization percentage"
// //                 />
// //               </label>
// //               <button
// //                 type="button"
// //                 className="bm-btn bm-btn-main"
// //                 disabled={
// //                   !canConfig || savingOrg || cycleLoading || !activeCycle
// //                 }
// //                 onClick={applyOrgPercentage}
// //               >
// //                 {savingOrg ? "Saving…" : "Apply org %"}
// //               </button>
// //             </div>
// //           </div>

// //           <div className="bm-pan">
// //             <div className="bm-pan-head">
// //               <b>Tech-ED Budget</b>
// //               <span className="bm-mut">Same % for every Tech-ED</span>
// //             </div>
// //             <div className="bm-pan-row">
// //               <label>
// //                 <small>% for all</small>
// //                 <input
// //                   className="bm-pin bm-pin-big"
// //                   type="number"
// //                   min="0"
// //                   max="100"
// //                   step="0.1"
// //                   placeholder="%"
// //                   value={allPct}
// //                   disabled={!canConfig || !orgApplied || savingOrg}
// //                   onFocus={selectOnFocus}
// //                   onChange={(e) => applyPctToAll(e.target.value)}
// //                   aria-label="Percentage for all Tech-EDs"
// //                 />
// //               </label>
// //               <span className="bm-hint"></span>
// //               <button
// //                 type="button"
// //                 className="bm-btn"
// //                 disabled={!canConfig || (!pendingCount && !stagedCount)}
// //                 onClick={discard}
// //               >
// //                 Discard
// //               </button>
// //               <button
// //                 type="button"
// //                 className="bm-btn bm-btn-main"
// //                 disabled={!canConfig || !orgApplied || !draftCount || savingOrg}
// //                 onClick={() => apply()}
// //               >
// //                 Apply all
// //               </button>
// //               <button
// //                 type="button"
// //                 className="bm-btn bm-btn-main"
// //                 disabled={
// //                   !canConfig ||
// //                   !orgApplied ||
// //                   !stagedCount ||
// //                   draftCount > 0 ||
// //                   savingOrg
// //                 }
// //                 onClick={() => publishChanges()}
// //               >
// //                 {savingOrg ? "Publishing…" : "Publish all"}
// //               </button>
// //             </div>
// //           </div>
// //         </div>

// //         <div className="bm-tiles" aria-label="Organization budget summary">
// //           <div className="bm-tile">
// //             <small>Org budget base</small>
// //             <b>{money(orgBase)}</b>
// //           </div>
// //           <div className="bm-tile">
// //             <small>Original budget</small>
// //             <b>{orgApplied ? money(originalOrgBudget) : "—"}</b>
// //           </div>
// //           <div className="bm-tile bm-tile-hl">
// //             <small>Updated budget</small>
// //             <b>{orgApplied ? money(displayedOrgUpdated) : "—"}</b>
// //             {orgApplied
// //               ? deltaNode(originalOrgBudget, displayedOrgUpdated)
// //               : null}
// //             {orgApplied &&
// //             orgPending &&
// //             Math.round(previewOrgBudget) !== Math.round(displayedOrgUpdated) ? (
// //               <em className="bm-mut">
// //                 After pending: {money(previewOrgBudget)}
// //               </em>
// //             ) : null}
// //           </div>
// //           <div className="bm-tile">
// //             <small>Allotted to Tech-EDs</small>
// //             <b>
// //               {orgApplied && displayedOrgUpdated > 0
// //                 ? pct2((appliedTotal / displayedOrgUpdated) * 100)
// //                 : "—"}
// //             </b>
// //             {orgApplied ? (
// //               <em className="bm-mut">
// //                 {money(appliedTotal)} of {money(displayedOrgUpdated)}
// //                 {Math.round(previewTotal) !== Math.round(appliedTotal) &&
// //                 previewOrgBudget > 0
// //                   ? " · After pending: " +
// //                     pct2((previewTotal / previewOrgBudget) * 100)
// //                   : ""}
// //                 {availableAfterAllocation < -0.5
// //                   ? " · over by " + money(-availableAfterAllocation)
// //                   : ""}
// //               </em>
// //             ) : null}
// //           </div>
// //           <div className="bm-tile">
// //             <small>Budget utilised</small>
// //             <b>
// //               {orgApplied && displayedOrgUpdated > 0
// //                 ? pct2((displayedUtilized / displayedOrgUpdated) * 100)
// //                 : "—"}
// //             </b>
// //             {orgApplied && displayedOrgUpdated > 0 ? (
// //               <em className="bm-mut">
// //                 {money(displayedUtilized)} of {money(displayedOrgUpdated)}
// //               </em>
// //             ) : null}
// //           </div>
// //           <div className="bm-tile">
// //             <small>Team count</small>
// //             <b>
// //               {orgApplied ? (
// //                 <>
// //                   {orgOriginalCount} → {orgCurrentCount}
// //                 </>
// //               ) : (
// //                 "—"
// //               )}
// //             </b>
// //           </div>
// //         </div>

// //         <span className="bm-chip">Tech-EDs</span>

// //         <div className="bm-tw">
// //           <table className="bm-table">
// //             <thead>
// //               <tr>
// //                 {HR_COLS.map(([h, right, menu], i) => (
// //                   <th
// //                     key={h}
// //                     className={
// //                       (right ? "bm-n" : "") + (gridFilters[i] ? " bm-filt" : "")
// //                     }
// //                   >
// //                     {h}
// //                     {menu ? (
// //                       <button
// //                         type="button"
// //                         className="bm-dd"
// //                         aria-label={h + " column menu"}
// //                         onClick={(e) => openColMenu(e, i)}
// //                       >
// //                         {gridSort && gridSort.c === i
// //                           ? gridSort.d > 0
// //                             ? "↑"
// //                             : "↓"
// //                           : "▾"}
// //                       </button>
// //                     ) : null}
// //                   </th>
// //                 ))}
// //               </tr>
// //             </thead>
// //             <tbody>
// //               {orgApplied && rows.length ? (
// //                 visibleRows.map((r, rowIdx) => {
// //                   const p = previewPct(r);
// //                   const changing = Number(p) !== r.pct;
// //                   const hasPending = Object.prototype.hasOwnProperty.call(
// //                     pending,
// //                     r.name,
// //                   );
// //                   const hasStaged =
// //                     Object.prototype.hasOwnProperty.call(staged, r.name) &&
// //                     Number(staged[r.name]) !== Number(r.pct);
// //                   const open = !!history[r.name];
// //                   const rowAudit = auditState.techEd.filter(
// //                     (a) => a.owner === r.name,
// //                   );
// //                   const sourceOverride =
// //                     overrides[r.name] ||
// //                     (hasPending && Number(p) !== amount(orgPct));
// //                   const tag = hasStaged
// //                     ? r.pctSet
// //                       ? "Change applied · not published (live " +
// //                         Number(r.pct).toFixed(2) +
// //                         ")"
// //                       : "Applied · not published"
// //                     : !r.pctSet
// //                       ? "No % yet"
// //                       : "";
// //                   return (
// //                     <FragmentRow key={r.name}>
// //                       <tr
// //                         className={
// //                           "bm-data " +
// //                           (rowIdx % 2 ? "bm-be" : "bm-bo") +
// //                           (hasPending ? " bm-edrow" : "")
// //                         }
// //                       >
// //                         <td className="bm-rl" style={wrapStyle(0)}>
// //                           {r.name}
// //                           {tag ? (
// //                             <>
// //                               {" "}
// //                               <span className="bm-tag">{tag}</span>
// //                             </>
// //                           ) : null}
// //                         </td>
// //                         <td className="bm-n" style={wrapStyle(1)}>
// //                           {money(r.base)}
// //                         </td>
// //                         <td className="bm-in">
// //                           <div className="bm-pin-cell">
// //                             <input
// //                               className={"bm-pin" + (hasPending ? " ed" : "")}
// //                               type="number"
// //                               min="0"
// //                               max="100"
// //                               step="0.1"
// //                               placeholder="Enter %"
// //                               value={p}
// //                               disabled={!canConfig}
// //                               onFocus={selectOnFocus}
// //                               title={
// //                                 changing
// //                                   ? Number(r.pct).toFixed(2) +
// //                                     " → " +
// //                                     Number(p).toFixed(2) +
// //                                     " (not applied yet)"
// //                                   : undefined
// //                               }
// //                               onChange={(e) =>
// //                                 setRowPct(r.name, e.target.value)
// //                               }
// //                               aria-label={"Percentage for " + r.name}
// //                             />
// //                           </div>
// //                           {sourceOverride ? (
// //                             <div className="bm-source">
// //                               <span className="bm-source-override">
// //                                 Override
// //                               </span>
// //                               <button
// //                                 type="button"
// //                                 className="bm-text-action"
// //                                 onClick={() => resetRow(r.name)}
// //                               >
// //                                 Reset to org %
// //                               </button>
// //                             </div>
// //                           ) : null}
// //                         </td>
// //                         <td className="bm-n bm-calc" style={wrapStyle(3)}>
// //                           {money(previewBudget(r))}
// //                         </td>
// //                         <td className="bm-n" style={wrapStyle(4)}>
// //                           {money(rowOriginal(r))}
// //                         </td>
// //                         <td className="bm-n" style={wrapStyle(5)}>
// //                           {money(r.updated)}
// //                         </td>
// //                         <td className="bm-n" style={wrapStyle(6)}>
// //                           {r.team0}
// //                         </td>
// //                         <td className="bm-n" style={wrapStyle(7)}>
// //                           {r.team}
// //                         </td>
// //                         <td>
// //                           <input
// //                             type="text"
// //                             className="bm-txt bm-reason"
// //                             placeholder="Reason (optional)"
// //                             value={
// //                               rowReasons[r.name] ?? stagedReasons[r.name] ?? ""
// //                             }
// //                             disabled={!canConfig || (!hasPending && !hasStaged)}
// //                             readOnly={!hasPending && hasStaged}
// //                             onChange={(e) =>
// //                               setRowReasons((x) => ({
// //                                 ...x,
// //                                 [r.name]: e.target.value,
// //                               }))
// //                             }
// //                             aria-label={"Reason for " + r.name}
// //                           />
// //                         </td>
// //                         <td className="bm-ract">
// //                           <button
// //                             type="button"
// //                             className="bm-hbtn bm-hbtn-apply"
// //                             disabled={!canConfig || !hasPending || savingOrg}
// //                             onClick={() => apply(r.name)}
// //                           >
// //                             Apply
// //                           </button>{" "}
// //                           <button
// //                             type="button"
// //                             className="bm-hbtn bm-hbtn-pub"
// //                             disabled={
// //                               !canConfig ||
// //                               !hasStaged ||
// //                               hasPending ||
// //                               savingOrg
// //                             }
// //                             onClick={() => publishChanges(r.name)}
// //                           >
// //                             Publish
// //                           </button>
// //                         </td>
// //                         <td>
// //                           {canAudit ? (
// //                             <button
// //                               type="button"
// //                               className="bm-hbtn"
// //                               aria-expanded={open}
// //                               onClick={() =>
// //                                 setHistory((x) => ({
// //                                   ...x,
// //                                   [r.name]: !x[r.name],
// //                                 }))
// //                               }
// //                             >
// //                               History {open ? "▴" : "▾"}
// //                             </button>
// //                           ) : (
// //                             <span className="bm-mut">—</span>
// //                           )}
// //                         </td>
// //                       </tr>
// //                       {open && canAudit ? (
// //                         <tr className="bm-sub">
// //                           <td colSpan={HR_COLS.length}>
// //                             <div className="bm-hist">
// //                               <AuditTable rows={rowAudit} />
// //                             </div>
// //                           </td>
// //                         </tr>
// //                       ) : null}
// //                     </FragmentRow>
// //                   );
// //                 })
// //               ) : (
// //                 <tr>
// //                   <td colSpan={HR_COLS.length} className="bm-empty">
// //                     {!orgApplied
// //                       ? "Press Apply org % to load the Tech-ED list from the Appraisal Sheet."
// //                       : budgetLoading
// //                         ? "Loading Tech-ED budget rows…"
// //                         : "No Tech-ED assignments were found for this appraisal cycle."}
// //                   </td>
// //                 </tr>
// //               )}
// //               {orgApplied && rows.length ? (
// //                 <tr className="bm-tot">
// //                   <td>Total</td>
// //                   <td className="bm-n">{money(visibleTotal.base)}</td>
// //                   <td></td>
// //                   <td className="bm-n">{money(visibleTotal.budget)}</td>
// //                   <td className="bm-n">{money(visibleTotal.original)}</td>
// //                   <td className="bm-n">{money(visibleTotal.updated)}</td>
// //                   <td className="bm-n">{visibleTotal.team0}</td>
// //                   <td className="bm-n">{visibleTotal.team}</td>
// //                   <td></td>
// //                   <td></td>
// //                   <td></td>
// //                 </tr>
// //               ) : null}
// //             </tbody>
// //           </table>
// //         </div>

// //         {colMenu ? (
// //           <ColumnMenu
// //             key={colMenu.c}
// //             rect={colMenu.rect}
// //             values={colMenu.values}
// //             filter={gridFilters[colMenu.c]}
// //             wrap={gridWrap[colMenu.c] !== false}
// //             onSort={(d) => {
// //               setGridSort({ c: colMenu.c, d });
// //               setColMenu(null);
// //             }}
// //             onWrap={(on) => setGridWrap((w) => ({ ...w, [colMenu.c]: on }))}
// //             onApply={(f) => {
// //               setGridFilters((cur) => {
// //                 const next = { ...cur };
// //                 if (f) next[colMenu.c] = f;
// //                 else delete next[colMenu.c];
// //                 return next;
// //               });
// //               setColMenu(null);
// //             }}
// //             onClear={() => {
// //               setGridFilters((cur) => {
// //                 const next = { ...cur };
// //                 delete next[colMenu.c];
// //                 return next;
// //               });
// //               setColMenu(null);
// //             }}
// //           />
// //         ) : null}

// //         <div className="bm-foot">
// //           {!orgApplied
// //             ? "Apply org % first to load the Tech-ED list"
// //             : stripMessage +
// //               (stagedCount
// //                 ? " · " + stagedCount + " applied, not published"
// //                 : "") +
// //               (notPublishedCount
// //                 ? " · " +
// //                   notPublishedCount +
// //                   " Tech-ED" +
// //                   (notPublishedCount > 1 ? "s" : "") +
// //                   " not published"
// //                 : "")}
// //         </div>
// //       </div>
// //     </div>
// //   );
// // }

// // /* tbody can hold several <tr> per item; a fragment keeps the table valid. */
// // function FragmentRow({ children }) {
// //   return <>{children}</>;
// // }

// // function HRAuditTrail() {
// //   const {
// //     techEdOwners = [],
// //     employeeRows = [],
// //     activeBudgetCycleId = "",
// //   } = useBudget();
// //   // The Tech-Ed filter must come from the budget roster. The old screen
// //   // referenced an undefined local variable named "rows" and crashed on mount.
// //   const rows = useMemo(() => {
// //     const seen = new Set();
// //     return techEdOwners
// //       .map((item) => {
// //         const value = ownerName(
// //           item.assignment || item.name || item.employee_id || item.row_id,
// //           employeeRows,
// //         );
// //         return { name: value };
// //       })
// //       .filter((item) => {
// //         const key = normalizeOwnerKey(item.name);
// //         if (!key || seen.has(key)) return false;
// //         seen.add(key);
// //         return true;
// //       })
// //       .sort((a, b) => a.name.localeCompare(b.name));
// //   }, [techEdOwners, employeeRows]);
// //   const [orgDates, setOrgDates] = useState({ from: "", to: "" });
// //   const [tedDates, setTedDates] = useState({ from: "", to: "" });
// //   const [filter, setFilter] = useState("all");
// //   const [auditState, setAuditState] = useState(() => readBudgetAudit());

// //   useEffect(() => {
// //     const refreshAudit = () => setAuditState(readBudgetAudit());
// //     refreshAudit();
// //     if (typeof window !== "undefined") {
// //       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
// //       window.addEventListener("storage", refreshAudit);
// //     }
// //     return () => {
// //       if (typeof window !== "undefined") {
// //         window.removeEventListener(
// //           "appraisal:budget-audit-updated",
// //           refreshAudit,
// //         );
// //         window.removeEventListener("storage", refreshAudit);
// //       }
// //     };
// //   }, []);

// //   // Local audit entries are retained for historical reference but the current
// //   // screen only shows entries belonging to the Active appraisal cycle.
// //   const orgRows = auditState.org.filter(
// //     (r) =>
// //       Boolean(activeBudgetCycleId) &&
// //       String(r.cycleId || "") === String(activeBudgetCycleId) &&
// //       (!orgDates.from || r.date >= orgDates.from) &&
// //       (!orgDates.to || r.date <= orgDates.to),
// //   );
// //   const tedRows = auditState.techEd.filter(
// //     (r) =>
// //       Boolean(activeBudgetCycleId) &&
// //       String(r.cycleId || "") === String(activeBudgetCycleId) &&
// //       (!tedDates.from || r.date >= tedDates.from) &&
// //       (!tedDates.to || r.date <= tedDates.to) &&
// //       (filter === "all" || r.owner === filter),
// //   );

// //   return (
// //     <div className="flex flex-col gap-2">
// //       <div className="px-1 text-right text-[11px] text-slate-600">
// //         Audit lines can't be edited or deleted
// //       </div>
// //       <section
// //         className="overflow-hidden rounded-[10px] border bg-white"
// //         style={{ borderColor: BORDER }}
// //       >
// //         <div
// //           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
// //           style={{ background: NAVY }}
// //         >
// //           Org % — Audit Trail
// //         </div>
// //         <div className="p-3.5">
// //           <AuditTable
// //             rows={orgRows}
// //             dateFilter={orgDates}
// //             onDateFilter={setOrgDates}
// //             showOwner={false}
// //             budgetLabel="Org Budget"
// //           />
// //         </div>
// //       </section>
// //       <section
// //         className="overflow-hidden rounded-[10px] border bg-white"
// //         style={{ borderColor: BORDER }}
// //       >
// //         <div
// //           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
// //           style={{ background: NAVY }}
// //         >
// //           Tech-ED % — Audit Trail
// //         </div>
// //         <div className="flex items-center gap-2 border-b border-[#e1e5eb] px-3.5 py-2 text-[12px]">
// //           <label>
// //             Tech-ED
// //             <select
// //               value={filter}
// //               onChange={(e) => setFilter(e.target.value)}
// //               className="ml-2 h-7 rounded border border-[#cbd3df] px-2"
// //             >
// //               <option value="all">All</option>
// //               {rows.map((r) => (
// //                 <option key={r.name} value={r.name}>
// //                   {r.name}
// //                 </option>
// //               ))}
// //             </select>
// //           </label>
// //         </div>
// //         <div className="p-3.5">
// //           <AuditTable
// //             rows={tedRows}
// //             dateFilter={tedDates}
// //             onDateFilter={setTedDates}
// //             ownerLabel="Tech-ED"
// //           />
// //         </div>
// //       </section>
// //     </div>
// //   );
// // }

// // /* =====================================================================
// //    PAGE SWITCH
// //    ===================================================================== */
// // export function BudgetMasterPage() {
// //   const user = useCatalystUser();
// //   const role = String(user?.role || "")
// //     .trim()
// //     .toLowerCase()
// //     .replace(/[^a-z0-9]/g, "");
// //   const isHR =
// //     role === "hr" || role === "humanresources" || role === "hroperation";
// //   const canAudit = useAccess().canAction("viewAudit");
// //   const [tab, setTab] = useState("apply");

// //   const tabClass = (active) =>
// //     "h-11 border-b-2 px-1.5 text-[14px] transition-colors " +
// //     (active
// //       ? "border-[#102A43] font-extrabold text-[#102A43]"
// //       : "border-transparent font-semibold text-[#4B5563] hover:text-[#102A43]");

// //   return (
// //     <div
// //       className="w-full"
// //       style={{
// //         fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
// //         fontVariantNumeric: "tabular-nums",
// //         color: "#0f1f33",
// //       }}
// //     >
// //       {isHR ? (
// //         <>
// //           <div
// //             role="tablist"
// //             className="mb-2.5 flex items-center gap-5 border-b border-[#E5E7EB] bg-white px-5"
// //           >
// //             <button
// //               type="button"
// //               role="tab"
// //               aria-selected={tab === "apply"}
// //               onClick={() => setTab("apply")}
// //               className={tabClass(tab === "apply")}
// //             >
// //               Apply Budget
// //             </button>
// //             {canAudit && (
// //               <button
// //                 type="button"
// //                 role="tab"
// //                 aria-selected={tab === "audit"}
// //                 onClick={() => setTab("audit")}
// //                 className={tabClass(tab === "audit")}
// //               >
// //                 Audit Trail
// //               </button>
// //             )}
// //           </div>
// //           {tab === "apply" || !canAudit ? <HRApplyBudget /> : <HRAuditTrail />}
// //         </>
// //       ) : (
// //         <TechEdBudgetMasterPage />
// //       )}
// //     </div>
// //   );
// // }

// // export { TechEdBudgetMasterPage };


// import { money as formatMoney } from "@/lib/currency-format";
// import { useEffect, useMemo, useRef, useState } from "react";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { useAccess, useScreenFields } from "@/lib/access-store";
// import { useBudget, techEdOwnerForLogin } from "@/lib/budget-store";
// import { useAppraisal } from "@/lib/appraisal-store";
// import { TechEdBudgetMasterPage } from "./TechEdBudgetMasterPage";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
// import { matchesCycleLocation } from "@/lib/location-store";
// import { useSelectedCycleType } from "@/lib/cycle-type-store";
// import {
//   FilterStatus,
//   FilterTh,
//   ResizableCols,
//   filterTableCss,
//   resizableTableStyle,
//   useColumnResize,
//   useTableFilters,
// } from "./FilterableTable";

// const NAVY = "#102A43";
// const TEAL = "#2F6FED";
// const BORDER = "#D5DFEB";
// const BUDGET_AUDIT_STORAGE_KEY = "excel-appraisal-budget-audit-v1";

// function readBudgetAudit() {
//   if (typeof window === "undefined") return { org: [], techEd: [] };
//   try {
//     const parsed = JSON.parse(
//       window.localStorage.getItem(BUDGET_AUDIT_STORAGE_KEY) || "{}",
//     );
//     return {
//       org: Array.isArray(parsed.org) ? parsed.org : [],
//       techEd: Array.isArray(parsed.techEd) ? parsed.techEd : [],
//     };
//   } catch (_) {
//     return { org: [], techEd: [] };
//   }
// }

// function recordBudgetAudit(kind, entries) {
//   if (
//     typeof window === "undefined" ||
//     !Array.isArray(entries) ||
//     !entries.length
//   )
//     return;
//   try {
//     const current = readBudgetAudit();
//     const key = kind === "org" ? "org" : "techEd";
//     current[key] = [...entries, ...current[key]].slice(0, 2000);
//     window.localStorage.setItem(
//       BUDGET_AUDIT_STORAGE_KEY,
//       JSON.stringify(current),
//     );
//     window.dispatchEvent(new CustomEvent("appraisal:budget-audit-updated"));
//   } catch (error) {
//     // Audit-storage restrictions must not misreport a successfully saved budget as failed.
//     console.error("Could not persist local budget audit history:", error);
//   }
// }

// // "Original" budgets are captured the first time a budget is marked and kept
// // in this browser, so later % changes only move the Updated figures.
// const ORIGINAL_SNAPSHOT_KEY = "excel-appraisal-budget-original-v1";

// function readOriginalSnapshots() {
//   if (typeof window === "undefined") return {};
//   try {
//     const parsed = JSON.parse(
//       window.localStorage.getItem(ORIGINAL_SNAPSHOT_KEY) || "{}",
//     );
//     return parsed && typeof parsed === "object" ? parsed : {};
//   } catch (_) {
//     return {};
//   }
// }

// function writeOriginalSnapshots(value) {
//   if (typeof window === "undefined") return;
//   try {
//     window.localStorage.setItem(ORIGINAL_SNAPSHOT_KEY, JSON.stringify(value));
//   } catch (_) {
//     // Storage may be blocked; the screen still works from server values.
//   }
// }

// /* ---------- helpers ---------- */
// // Last good "EMP ID - Name" label per Tech-ED. It lives outside the component so
// // it survives leaving this screen and coming back (the component remounts, but
// // the app does not reload, so a ref would start empty again).
// const OWNER_LABEL_CACHE = new Map();
// function normalizeOwnerKey(value) {
//   const text = String(value || "")
//     .trim()
//     .toLowerCase()
//     .replace(/\s+/g, " ");
//   // Only treat an ID-looking prefix as an ID. A plain name (including names
//   // containing hyphens) must remain a searchable owner value.
//   const pair = text.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   return pair ? pair[1] : text;
// }

// function canonicalOwnerKey(value, employees = []) {
//   const raw = String(value || "").trim();
//   if (!raw) return "";
//   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   const rawId = pair ? pair[1].trim() : "";
//   const rawName = pair ? pair[2].trim() : raw;
//   const valuesFor = (employee) =>
//     [
//       employee.row_id,
//       employee.ROWID,
//       employee.emp_id,
//       employee.employee_id,
//       employee.name,
//       employee.employee_name,
//       employee.emp_name,
//       employee.email,
//       employee.email_id,
//     ]
//       .filter(Boolean)
//       .map(normalizeOwnerKey);
//   const matched = employees.find((employee) => {
//     const values = valuesFor(employee);
//     return (
//       values.includes(normalizeOwnerKey(raw)) ||
//       (rawId && values.includes(normalizeOwnerKey(rawId))) ||
//       (rawName && values.includes(normalizeOwnerKey(rawName)))
//     );
//   });
//   if (matched) {
//     const id = String(matched.emp_id || matched.employee_id || "").trim();
//     const name = String(
//       matched.name || matched.employee_name || matched.emp_name || "",
//     ).trim();
//     return normalizeOwnerKey(id || name || raw);
//   }
//   return normalizeOwnerKey(rawId || raw);
// }

// function ownerName(value, employees = []) {
//   const raw = String(value || "").trim();
//   if (!raw) return "Unassigned";
//   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   const rawId = pair ? pair[1].trim() : "";
//   const rawName = pair ? pair[2].trim() : raw;
//   const person = employees.find((employee) => {
//     const id = String(employee.emp_id || employee.employee_id || "").trim();
//     const name = String(
//       employee.name || employee.employee_name || employee.emp_name || "",
//     ).trim();
//     const email = String(employee.email || employee.email_id || "").trim();
//     return [id, name, email].some(
//       (candidate) =>
//         candidate &&
//         [
//           normalizeOwnerKey(raw),
//           normalizeOwnerKey(rawId),
//           normalizeOwnerKey(rawName),
//         ]
//           .filter(Boolean)
//           .includes(normalizeOwnerKey(candidate)),
//     );
//   });
//   if (person) {
//     const id = String(person.emp_id || person.employee_id || "").trim();
//     const name = String(
//       person.name || person.employee_name || person.emp_name || "",
//     ).trim();
//     return id && name ? id + " - " + name : name || id || raw;
//   }
//   // Not in the roster (for example an employee who has left): keep the ID with
//   // the name so the Tech-ED always reads "EMP ID - Name".
//   return pair ? pair[1].trim() + " - " + pair[2].trim() : raw;
// }

// function amount(value) {
//   if (typeof value === "number") return Number.isFinite(value) ? value : 0;
//   if (value === null || value === undefined || value === "") return 0;
//   const n = Number(
//     String(value)
//       .trim()
//       .replace(/[₹,\s]/g, "")
//       .replace(/^(?:INR|Rs\.?)/i, ""),
//   );
//   return Number.isFinite(n) ? n : 0;
// }

// // Amount with Indian grouping (no lakh rounding), e.g. 12,34,567.50
// function money(value) {
//   return formatMoney(Math.round(amount(value)));
// }

// // Select the whole value when a % field gets focus (click or Tab).
// function selectOnFocus(event) {
//   const input = event.currentTarget;
//   requestAnimationFrame(() => {
//     if (document.activeElement === input) input.select();
//   });
// }

// // Two-decimal percentage for the summary tiles.
// function pct2(value) {
//   return Number(value || 0).toFixed(2) + "%";
// }

// // Budget = base x % / 100 (same rule as the Tech ED screens and the budget engine).
// function bud(base, pct) {
//   return (amount(base) * amount(pct)) / 100;
// }

// // Original / Updated for one Tech ED row. Updated always follows base x %.
// // A stored "calculated" figure is the original snapshot; values saved under
// // the older base x (1 + %) rule are larger than the base, so they are ignored.
// function deriveRowBudgets(base, pct, pctSet, calculated) {
//   const updated = pctSet ? bud(base, pct) : 0;
//   const original = snapshotBudget(calculated, base) || updated;
//   return { original, updated };
// }

// // The "original" snapshot is the budget captured the first time a % was applied.
// // Snapshots saved under the older base x (1 + %) rule are above the base; taking
// // the base off gives the same figure under base x % / 100.
// function snapshotBudget(calculated, base) {
//   const value = amount(calculated);
//   const b = amount(base);
//   if (value <= 0) return 0;
//   return value > b + 0.5 ? Math.max(value - b, 0) : value;
// }

// function dateText(value) {
//   if (!value) return "—";
//   const p = String(value).split("-");
//   if (p.length !== 3) return value;
//   return (
//     p[2] +
//     "-" +
//     [
//       "Jan",
//       "Feb",
//       "Mar",
//       "Apr",
//       "May",
//       "Jun",
//       "Jul",
//       "Aug",
//       "Sep",
//       "Oct",
//       "Nov",
//       "Dec",
//     ][Number(p[1]) - 1]
//   );
// }

// function Panel({ title, count, open, onToggle, children }) {
//   return (
//     <section
//       className="overflow-hidden rounded-[10px] border bg-white shadow-[0_1px_2px_rgba(18,48,79,.06)]"
//       style={{ borderColor: BORDER }}
//     >
//       <button
//         type="button"
//         onClick={onToggle}
//         aria-expanded={open}
//         className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] font-semibold tracking-[.15px] text-white"
//         style={{ background: NAVY }}
//       >
//         <span>
//           {title}
//           {count ? (
//             <span className="ml-2 font-normal text-[#d6e4f5]">{count}</span>
//           ) : null}
//         </span>
//         <span className="text-[12px]">{open ? "▾" : "▸"}</span>
//       </button>
//       {open ? children : null}
//     </section>
//   );
// }

// /* Audit table: header alignment matches value alignment (numbers right, text left). */
// const AUDIT_COLS = [
//   ["Date", false],
//   ["Owner", false],
//   ["Old %", true],
//   ["New %", true],
//   ["Budget Before", true],
//   ["Budget After", true],
//   ["Changed By", false],
//   ["Reason", false],
// ];

// /* Date-range filter shown in the Date column header (replaces the old
//    From / To bar). Filtering is UI only: it narrows the rows already loaded. */
// function DateRangeFilter({ value, onChange }) {
//   const [open, setOpen] = useState(false);
//   const [draft, setDraft] = useState(value);
//   const [style, setStyle] = useState({});
//   const btnRef = useRef(null);
//   const panelRef = useRef(null);
//   const active = Boolean(value.from || value.to);

//   useEffect(() => {
//     if (!open) return undefined;
//     const onDown = (event) => {
//       if (
//         panelRef.current?.contains(event.target) ||
//         btnRef.current?.contains(event.target)
//       )
//         return;
//       setOpen(false);
//     };
//     const onKey = (event) => event.key === "Escape" && setOpen(false);
//     const close = () => setOpen(false);
//     document.addEventListener("mousedown", onDown, true);
//     document.addEventListener("keydown", onKey);
//     window.addEventListener("scroll", close, true);
//     window.addEventListener("resize", close);
//     return () => {
//       document.removeEventListener("mousedown", onDown, true);
//       document.removeEventListener("keydown", onKey);
//       window.removeEventListener("scroll", close, true);
//       window.removeEventListener("resize", close);
//     };
//   }, [open]);

//   const toggle = () => {
//     if (open) return setOpen(false);
//     const rect = btnRef.current.getBoundingClientRect();
//     const width = 230;
//     setStyle({
//       position: "fixed",
//       top: rect.bottom + 4,
//       left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
//       width,
//       zIndex: 999999,
//     });
//     setDraft(value);
//     setOpen(true);
//   };

//   const apply = () => {
//     let { from, to } = draft;
//     if (from && to && from > to) [from, to] = [to, from];
//     onChange({ from, to });
//     setOpen(false);
//   };
//   const clear = () => {
//     onChange({ from: "", to: "" });
//     setDraft({ from: "", to: "" });
//     setOpen(false);
//   };
//   const input =
//     "mt-1 h-8 w-full rounded border border-[#cbd3df] px-2 text-[12px] font-normal text-[#0f1f33]";

//   return (
//     <span className="relative inline-flex align-middle">
//       <button
//         ref={btnRef}
//         type="button"
//         onClick={toggle}
//         title="Filter Date"
//         aria-label="Filter Date"
//         aria-expanded={open}
//         className={
//           "ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded " +
//           (active
//             ? "bg-[#102A43] text-white"
//             : "text-[#64748b] hover:bg-[#e8edf3]")
//         }
//       >
//         <svg
//           width="12"
//           height="12"
//           viewBox="0 0 24 24"
//           fill="none"
//           stroke="currentColor"
//           strokeWidth="2.2"
//           strokeLinecap="round"
//           strokeLinejoin="round"
//           aria-hidden="true"
//         >
//           <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
//         </svg>
//       </button>
//       {open && (
//         <div
//           ref={panelRef}
//           style={style}
//           className="rounded-lg border border-[#d7dce3] bg-white p-3 text-left text-[12px] font-semibold text-[#334155] shadow-xl"
//         >
//           <label className="block">
//             From
//             <input
//               type="date"
//               value={draft.from}
//               onChange={(e) => setDraft({ ...draft, from: e.target.value })}
//               className={input}
//             />
//           </label>
//           <label className="mt-2 block">
//             To
//             <input
//               type="date"
//               value={draft.to}
//               onChange={(e) => setDraft({ ...draft, to: e.target.value })}
//               className={input}
//             />
//           </label>
//           <div className="mt-3 flex gap-2">
//             <button
//               type="button"
//               onClick={apply}
//               className="h-7 flex-1 rounded bg-[#102A43] text-[12px] font-semibold text-white"
//             >
//               Apply
//             </button>
//             <button
//               type="button"
//               onClick={clear}
//               className="h-7 flex-1 rounded border border-[#cbd3df] text-[12px] font-semibold text-[#334155] hover:bg-[#f1f5f9]"
//             >
//               Clear
//             </button>
//           </div>
//         </div>
//       )}
//     </span>
//   );
// }

// function AuditTable({
//   dateFilter,
//   onDateFilter,
//   rows,
//   showOwner = true,
//   ownerLabel = "Owner",
//   budgetLabel = "Budget",
//   amountMode = false,
// }) {
//   const cols = AUDIT_COLS.filter(([h]) =>
//     (showOwner || h !== "Owner") &&
//     (!amountMode || (h !== "Budget Before" && h !== "Budget After")),
//   ).map(([h, r]) => [
//     h === "Owner"
//       ? ownerLabel
//       : amountMode && h === "Old %"
//         ? "Old Amount"
//         : amountMode && h === "New %"
//           ? "New Amount"
//           : h === "Budget Before"
//             ? budgetLabel + " Before"
//             : h === "Budget After"
//               ? budgetLabel + " After"
//               : h,
//     r,
//   ]);
//   const td = "border-b border-[#edf0f4] px-4 py-2 align-middle ";
//   return (
//     <div className="w-full overflow-x-auto">
//       <table className="w-full min-w-[980px] table-fixed border-collapse text-[12px] tabular-nums">
//         <colgroup>
//           {cols.map(([h]) => (
//             <col key={h} />
//           ))}
//         </colgroup>
//         <thead>
//           <tr>
//             {cols.map(([h, right]) => (
//               <th
//                 key={h}
//                 className={
//                   "border-b border-[#d7dce3] px-4 py-2 text-[11px] font-bold text-[#1e3a5f] " +
//                   (right ? "text-right" : "text-left")
//                 }
//               >
//                 {h}
//                 {h === "Date" && onDateFilter ? (
//                   <DateRangeFilter value={dateFilter} onChange={onDateFilter} />
//                 ) : null}
//               </th>
//             ))}
//           </tr>
//         </thead>
//         <tbody>
//           {rows.length ? (
//             rows.map((r, i) => (
//               <tr key={i}>
//                 <td className={td + "whitespace-nowrap"}>
//                   {dateText(r.date)}
//                   {r.time ? " " + r.time : ""}
//                 </td>
//                 {showOwner ? (
//                   <td className={td + "font-bold"}>{r.owner}</td>
//                 ) : null}
//                 <td className={td + "text-right"}>
//                   {r.from == null ? "—" : amountMode ? money(r.from) : pct2(r.from)}
//                 </td>
//                 <td className={td + "text-right font-bold"}>
//                   {amountMode ? money(r.to) : pct2(r.to)}
//                 </td>
//                 {!amountMode ? (
//                   <>
//                     <td className={td + "text-right"}>
//                       {r.before == null ? "—" : money(r.before)}
//                     </td>
//                     <td className={td + "text-right"}>{money(r.after)}</td>
//                   </>
//                 ) : null}
//                 <td className={td}>{r.by}</td>
//                 <td className={td}>{r.reason || "—"}</td>
//               </tr>
//             ))
//           ) : (
//             <tr>
//               <td colSpan={cols.length} className="px-3 py-4 text-slate-500">
//                 No changes in this date range.
//               </td>
//             </tr>
//           )}
//         </tbody>
//       </table>
//     </div>
//   );
// }

// /* =====================================================================
//    HR LOGIN
//    ===================================================================== */
// // [label, right-aligned, has column menu]
// const HR_COLS = [
//   ["Tech-ED", false, true],
//   ["Budget Base", true, true],
//   ["% Applied", false, true],
//   ["Original", true, true],
//   ["Updated", true, true],
//   ["Original Count", true, true],
//   ["Current Count", true, true],
//   ["Reason", false, false],
//   ["Update", false, false],
//   ["Last Changed", false, false],
// ];

// // Default pixel widths of the Apply Budget grid (each column resizes on its own).
// const HR_W = {
//   name: 210,
//   base: 120,
//   pct: 130,
//   original: 120,
//   updated: 120,
//   origCount: 120,
//   curCount: 120,
//   reason: 200,
//   update: 150,
//   last: 130,
// };

// const BUDGET_MASTER_CSS = `
// .bm-root{--ink:#111827;--muted:#6B7280;--navy:#102A43;--link:#1559A6;--line:#E5E7EB;--th-bg:#E6EEF8;--th-line:#C9D8EC;--row-odd:#FBFCFE;--row-even:#F2F5F9;--row-hover:#EAF2FF;--rl-bg:#EEF3FA;--info-bg:#DCEBFF;--info-border:#B9D3F5;--info:#1D4FA8;--main:#2F6FED;--edited:#FFE066;--edited-border:#C9A400;--err:#C0392B;--ok:#15803D;width:100%;padding:12px;background:#D5DFEB;border-radius:14px;color:var(--ink);font-family:"Inter","Segoe UI",Arial,sans-serif;font-size:12.5px;font-variant-numeric:tabular-nums}
// .bm-root *{box-sizing:border-box}
// .bm-root :where(button,input,select){font:inherit;color:inherit}
// .bm-root button:focus-visible,.bm-root input:focus-visible{outline:2px solid #2F6FED;outline-offset:2px}
// .bm-root input[type=number]{-moz-appearance:textfield;appearance:textfield}
// .bm-root input[type=number]::-webkit-outer-spin-button,.bm-root input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
// .bm-sheet{display:flex;flex-direction:column;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px 0;overflow:hidden}
// .bm-mut{color:var(--muted)}.bm-dn{color:var(--err)}.bm-up{color:var(--ok)}

// .bm-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border:1px solid;border-radius:8px;padding:9px 12px;line-height:1.45;font-weight:600}
// .bm-alert-warning{border-color:#f2d27a;background:#fff8e1;color:#7a4b00}
// .bm-alert-error{border-color:#e7b5ad;background:#fff5f3;color:#7c2d12}
// .bm-alert button{border:0;background:none;font-weight:700;cursor:pointer}

// .bm-pans{display:grid;grid-template-columns:1fr 1fr;gap:12px}
// .bm-pan{min-width:0;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
// .bm-pan-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px;font-size:12.5px}
// .bm-pan-head b{color:var(--navy);font-size:13px}
// .bm-pan-row{display:flex;align-items:flex-end;gap:10px}
// .bm-pan-row label{display:block}
// .bm-pan-row label.bm-grow{flex:1;min-width:0}
// .bm-pan-row small{display:block;margin-bottom:3px;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// .bm-hint{flex:1 1 auto;min-width:0;padding-bottom:9px;color:var(--muted);font-size:11.5px}

// .bm-pin{width:84px;border:1px solid #9CA3AF;border-radius:5px;padding:5px 8px;background:#fff;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
// .bm-pin:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// .bm-pin-big{height:34px;width:84px;font-size:16px;font-weight:800;color:var(--navy)}
// .bm-pin::placeholder{color:#9CA3AF;font-weight:600}
// .bm-pin.ed{background:var(--edited);border-color:var(--edited-border)}
// .bm-txt{width:100%;min-width:0;height:34px;border:1px solid #D1D5DB;border-radius:6px;padding:6px 10px;background:#fff}
// .bm-txt:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// .bm-txt::placeholder{color:#9CA3AF}

// .bm-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border:1px solid #D1D5DB;background:#fff;border-radius:6px;padding:6px 12px;font-weight:700;white-space:nowrap;cursor:pointer}
// .bm-btn:hover:not(:disabled){background:#F9FAFB}
// .bm-btn:disabled{opacity:.45;cursor:not-allowed}
// .bm-btn-main{background:var(--main);border-color:var(--main);color:#fff;font-weight:800;text-transform:capitalize;letter-spacing:.03em}
// .bm-btn-main:hover:not(:disabled){background:#2560d4}

// .bm-tiles{display:flex;gap:8px;flex-wrap:wrap}
// .bm-tile{flex:1;min-width:110px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;background:#fff}
// .bm-tile small{display:block;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// .bm-tile b{display:block;margin-top:2px;color:var(--navy);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
// .bm-tile em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;font-weight:700}
// .bm-tile-hl{background:var(--info-bg);border-color:var(--info-border)}

// .bm-chip{align-self:flex-start;display:inline-block;background:var(--th-bg);color:var(--navy);border:1px solid var(--th-line);border-radius:5px;padding:3px 9px;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:capitalize}

// .bm-tw{border:1px solid var(--th-line);border-radius:8px;overflow:auto;max-height:68vh}
// .bm-table{width:100%;border-collapse:collapse}
// .bm-table th{position:sticky;top:0;z-index:4;background:var(--th-bg);color:var(--navy);font-size:10.5px;font-weight:700;text-align:left;padding:9px 11px;border-bottom:1px solid var(--th-line);vertical-align:top;line-height:1.25;white-space:normal}
// .bm-table td{padding:8px 11px;border-bottom:1px solid #F0F1F3;white-space:normal;overflow-wrap:anywhere;overflow:hidden;vertical-align:top;font-variant-numeric:tabular-nums}
// .bm-table .bm-n{text-align:right}
// .bm-table tbody tr.bm-bo td{background:var(--row-odd)}
// .bm-table tbody tr.bm-be td{background:var(--row-even)}
// /* frozen first column, sticky header and Total row */
// .bm-table th:first-child{left:0;z-index:6}
// .bm-table tbody tr:not(.bm-sub):not(.bm-tot) td:first-child{position:sticky;left:0;z-index:2;box-shadow:inset -1px 0 0 var(--th-line)}
// .bm-table tr.bm-tot td{position:sticky;bottom:0;z-index:3}
// .bm-table tr.bm-tot td:first-child{left:0;z-index:5}
// .bm-dd{display:inline-block;margin-left:4px;border:1px solid var(--th-line);background:#fff;border-radius:4px;font-size:9px;line-height:14px;min-width:16px;height:16px;padding:0;text-align:center;color:var(--navy);cursor:pointer;vertical-align:middle}
// .bm-table th.bm-filt .bm-dd::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#FFE066;border:1px solid #C9A400;margin-right:2px;vertical-align:middle}
// .bm-gmenu{position:fixed;z-index:60;width:240px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(16,42,67,.18);padding:8px;font-size:11.5px;font-weight:600;max-height:70vh;overflow:auto}
// .bm-gmenu .bm-gi{display:block;width:100%;text-align:left;background:none;border:0;padding:5px 6px;border-radius:5px;cursor:pointer;font-weight:600}
// .bm-gmenu .bm-gi:hover{background:var(--row-hover)}
// .bm-gmenu .bm-gi-check{display:flex;gap:6px;align-items:center}
// .bm-gmenu hr{border:0;border-top:1px solid var(--line);margin:6px 0}
// .bm-gmenu .bm-gl{color:var(--muted);font-size:10.5px;font-weight:800;text-transform:capitalize;letter-spacing:.05em;margin:2px 0 4px}
// .bm-gmenu select,.bm-gmenu input[type=text]{width:100%;border:1px solid #D1D5DB;border-radius:5px;padding:4px 6px;font-size:11.5px;margin-bottom:4px;background:#fff}
// .bm-gmenu .bm-gck{max-height:150px;overflow:auto;margin-top:2px}
// .bm-gmenu .bm-gck label{display:flex;gap:6px;align-items:center;padding:2px 4px}
// .bm-gmenu .bm-gb{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
// .bm-btn-pri{background:var(--navy);border-color:var(--navy);color:#fff}
// .bm-btn-pri:hover:not(:disabled){background:#17385a}
// .bm-table tbody tr.bm-data:hover td{background:var(--row-hover)}
// .bm-table td.bm-rl{background:var(--rl-bg)!important;color:var(--navy);font-weight:700;border-right:1px solid var(--th-line)}
// .bm-table td.bm-in{background:#FFF9DC!important}
// .bm-table tr.bm-edrow td.bm-rl{box-shadow:inset 4px 0 0 var(--edited-border)}
// .bm-table tr.bm-sub>td{background:#fff!important;padding:0}
// .bm-table tr.bm-tot td{background:var(--th-bg)!important;color:var(--navy);font-weight:800;border-top:1px solid var(--th-line)}
// .bm-table td.bm-calc{font-weight:800;color:var(--info)}
// .bm-tag{color:var(--muted);font-weight:500}
// .bm-empty{padding:16px!important;color:var(--muted);text-align:left}
// .bm-pin-cell{display:flex;align-items:center}
// .bm-table .bm-pin{width:100%;max-width:84px;min-width:44px}
// .bm-table .bm-pin.bad{border-color:var(--err);outline:1px solid var(--err)}
// .bm-reason{width:100%;min-width:0;height:28px;font-size:12px}
// .bm-ract{white-space:nowrap;overflow:hidden}
// .bm-hbtn{border:1px solid #D1D5DB;border-radius:12px;padding:2px 9px;font-size:11px;color:#4B5563;background:#fff;cursor:pointer}
// .bm-hbtn:disabled{opacity:.4;cursor:default}
// .bm-hbtn-apply:not(:disabled){background:var(--main);color:#fff;border-color:var(--main);font-weight:700}
// .bm-hbtn-apply:hover:not(:disabled){background:#2560d4}
// .bm-hbtn-pub:not(:disabled){background:var(--navy);color:#fff;border-color:var(--navy)}
// .bm-source{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
// .bm-source-override{display:inline-flex;align-items:center;border-radius:5px;padding:2px 8px;font-size:11px;font-weight:700;background:#FEF6E7;color:#B7791F}
// .bm-text-action{border:0;background:none;color:var(--link);font-size:11px;font-weight:600;cursor:pointer;padding:0 0 0 2px}
// .bm-hist{padding:10px 14px;background:#fff}
// .bm-root .bm-hist .w-full{min-width:900px}

// .bm-foot{margin:0 -16px;padding:12px 16px;border-top:1px solid var(--info-border);background:var(--info-bg);color:var(--info);font-weight:700}

// @media(max-width:1050px){.bm-pans{grid-template-columns:1fr}}
// @media(max-width:760px){.bm-root{padding:8px}.bm-sheet{padding:12px 12px 0}.bm-foot{margin:0 -12px}.bm-pan-row{flex-wrap:wrap}}

// ${filterTableCss(".bm-root", ".bm-table")}
// .bm-root .bm-table th.ft-th{position:sticky;top:0}
// .bm-root .bm-table th.ft-th:first-child{left:0}
// .bm-root .bm-table th.bm-n .ft-label{text-align:right}
// .bm-root .bm-table th.bm-n .ft-head{justify-content:flex-end}
// .bm-root .bm-tw .ft-status{margin:0}
// `;

// function deltaNode(from, to) {
//   const d = to - from;
//   if (Math.round(d) === 0) return <em className="bm-mut">no change</em>;
//   const down = d < 0;
//   return (
//     <em className={down ? "bm-dn" : "bm-up"}>
//       {down ? "▼" : "▲"} {money(Math.abs(d))} (
//       {((Math.abs(d) / (from || 1)) * 100).toFixed(2)}%)
//     </em>
//   );
// }

// /* ---------- Excel-style column menu (sort, wrap, condition, value list) ---------- */
// const MENU_OPS = [
//   ["contains", "contains"],
//   ["equals", "equals"],
//   ["not", "does not equal"],
//   ["gt", "is greater than"],
//   ["lt", "is less than"],
// ];

// function cellNumber(value) {
//   const t = String(value).replace(/[,\s%]/g, "");
//   return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
// }

// function compareCells(x, y) {
//   const nx = cellNumber(x);
//   const ny = cellNumber(y);
//   return !Number.isNaN(nx) && !Number.isNaN(ny)
//     ? nx - ny
//     : String(x).localeCompare(String(y));
// }

// function passesColumnFilter(filter, value) {
//   if (filter.vals && !filter.vals.includes(value)) return false;
//   if (filter.op && filter.val !== "") {
//     const a = cellNumber(value);
//     const b = cellNumber(filter.val);
//     const L = value.toLowerCase();
//     const R = filter.val.toLowerCase();
//     if (filter.op === "contains" && !L.includes(R)) return false;
//     if (filter.op === "equals" && L !== R && a !== b) return false;
//     if (filter.op === "not" && (L === R || a === b)) return false;
//     if (filter.op === "gt" && !(a > b)) return false;
//     if (filter.op === "lt" && !(a < b)) return false;
//   }
//   return true;
// }

// function ColumnMenu({
//   rect,
//   values,
//   filter,
//   wrap,
//   onSort,
//   onWrap,
//   onApply,
//   onClear,
// }) {
//   const [op, setOp] = useState(filter?.op || "");
//   const [val, setVal] = useState(filter?.val || "");
//   const [search, setSearch] = useState("");
//   const [checked, setChecked] = useState(() => new Set(filter?.vals || values));
//   const shown = values.filter((v) =>
//     v.toLowerCase().includes(search.toLowerCase()),
//   );
//   const allOn = shown.length > 0 && shown.every((v) => checked.has(v));
//   const left = Math.max(8, Math.min(rect.left, window.innerWidth - 256));
//   const top = Math.min(rect.bottom + 4, window.innerHeight - 120);

//   function toggleAll(on) {
//     setChecked((prev) => {
//       const next = new Set(prev);
//       shown.forEach((v) => (on ? next.add(v) : next.delete(v)));
//       return next;
//     });
//   }

//   function apply() {
//     const on = values.filter((v) => checked.has(v));
//     const next = {};
//     if (on.length < values.length) next.vals = on;
//     if (op && val.trim() !== "") {
//       next.op = op;
//       next.val = val.trim();
//     }
//     onApply(next.vals || next.op ? next : null);
//   }

//   return (
//     <div className="bm-gmenu" data-bm-menu style={{ left, top }}>
//       <button className="bm-gi" type="button" onClick={() => onSort(1)}>
//         Sort ↑
//       </button>
//       <button className="bm-gi" type="button" onClick={() => onSort(-1)}>
//         Sort ↓
//       </button>
//       <label className="bm-gi bm-gi-check">
//         <input
//           type="checkbox"
//           checked={wrap}
//           onChange={(e) => onWrap(e.target.checked)}
//         />{" "}
//         Wrap text in this column
//       </label>
//       <hr />
//       <div className="bm-gl">Condition</div>
//       <select value={op} onChange={(e) => setOp(e.target.value)}>
//         <option value="">No condition</option>
//         {MENU_OPS.map(([v, label]) => (
//           <option key={v} value={v}>
//             {label}
//           </option>
//         ))}
//       </select>
//       <input
//         type="text"
//         placeholder="Value"
//         value={val}
//         onChange={(e) => setVal(e.target.value)}
//       />
//       <hr />
//       <input
//         type="text"
//         placeholder="Search"
//         value={search}
//         onChange={(e) => setSearch(e.target.value)}
//       />
//       <div className="bm-gck">
//         <label>
//           <input
//             type="checkbox"
//             checked={allOn}
//             onChange={(e) => toggleAll(e.target.checked)}
//           />{" "}
//           Select all
//         </label>
//         {shown.map((v) => (
//           <label key={v}>
//             <input
//               type="checkbox"
//               checked={checked.has(v)}
//               onChange={(e) =>
//                 setChecked((prev) => {
//                   const next = new Set(prev);
//                   if (e.target.checked) next.add(v);
//                   else next.delete(v);
//                   return next;
//                 })
//               }
//             />{" "}
//             {v === "" ? "(blank)" : v}
//           </label>
//         ))}
//       </div>
//       <div className="bm-gb">
//         <button className="bm-btn" type="button" onClick={onClear}>
//           Clear
//         </button>
//         <button className="bm-btn bm-btn-pri" type="button" onClick={apply}>
//           Apply
//         </button>
//       </div>
//     </div>
//   );
// }

// function HRApplyBudget() {
//   const {
//     budgetMasterRows = [],
//     budgetDistributionRows = [],
//     employeeRows = [],
//     locationEmployeeRows = [],
//     techEdOwners = [],
//     currentUser = {},
//     updateBudget,
//     reload: reloadBudget,
//     loading: budgetLoading,
//     error: budgetError = "",
//     budgetWarning = "",
//     selectedLocation = "All",
//     activeBudgetCycleId = "",
//   } = useBudget();
//   // Dashboard is the source of truth for live Active + Eligible appraisal rows.
//   const { rows: dashboardRows = [], readOnlyCycle = false } = useAppraisal();
//   // Access rules (permissive when accessapi is unavailable).
//   const access = useAccess();
//   // Fields tab (Access screen) limits for this screen. Tech-ED (the row name) always stays on.
//   const fieldAccess = useScreenFields("budgetMaster");
//   const pctHidden = fieldAccess.hidden("Budget %");
//   const reasonHidden = fieldAccess.hidden("Reason for Change");
//   const updatedHidden = fieldAccess.hidden("Updated");
//   const teamHidden = fieldAccess.hidden("Team Size");
//   const budgetRole = String(currentUser.role || access.role || "")
//     .trim()
//     .toLowerCase()
//     .replace(/[^a-z0-9]/g, "");
//   const isLocationHrBudgetUser =
//     budgetRole === "locationhr" || access.role === "locationHr";
//   const isHRBudgetUser =
//     ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(
//       budgetRole,
//     );
//   // Location HR may override budget configuration for its assigned location
//   // and selected cycle. The budget API enforces that location/cycle boundary.
//   const canConfig =
//     (isLocationHrBudgetUser || (isHRBudgetUser || !readOnlyCycle)) &&
//     access.canScreen("budgetAllocation", "edit") &&
//     (isLocationHrBudgetUser || access.canAction("changeBudgetConfig"));
//   // Budget % / Reason for Change can only be typed when the field is Edit (and the action allows it).
//   const canEditPct = canConfig && fieldAccess.canEdit("Budget %");
//   const canEditReason = canConfig && fieldAccess.canEdit("Reason for Change");
//   const canAudit = access.canAction("viewAudit");
//   const [rows, setRows] = useState([]);
//   // Remembers "EMP001 - Name" labels so a later refresh can never downgrade a
//   // Tech-ED to just the employee ID.
//   const ownerLabelCache = useRef(OWNER_LABEL_CACHE);
//   const [orgPct, setOrgPct] = useState("");
//   const [pending, setPending] = useState({});
//   const [staged, setStaged] = useState({});
//   const [stagedReasons, setStagedReasons] = useState({});
//   // UI-only state: org-level reason, per-row reasons and the "% for all" field.
//   const [orgReason, setOrgReason] = useState("");
//   const [rowReasons, setRowReasons] = useState({});
//   const [allPct, setAllPct] = useState("");
//   const [error, setError] = useState("");
//   const [savingOrg, setSavingOrg] = useState(false);
//   const [origSnap, setOrigSnap] = useState(() => readOriginalSnapshots());
//   const [history, setHistory] = useState({});
//   const [auditState, setAuditState] = useState(() => readBudgetAudit());
//   useEffect(() => {
//     const refreshAudit = () => setAuditState(readBudgetAudit());
//     refreshAudit();
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
//       window.addEventListener("storage", refreshAudit);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:budget-audit-updated",
//           refreshAudit,
//         );
//         window.removeEventListener("storage", refreshAudit);
//       }
//     };
//   }, []);
//   const [overrides, setOverrides] = useState({});
//   const [activeCycle, setActiveCycle] = useState(null);
//   const [cycleLoading, setCycleLoading] = useState(true);
//   const appraisalCycles = useMemo(
//     () =>
//       budgetMasterRows
//         .map((row) => ({
//           id: String(row.appraisal_cycle_id || ""),
//           label: String(
//             row.appraisal_cycle_name ||
//               row.appraisal_cycle_id ||
//               "Unknown cycle",
//           ),
//         }))
//         .filter((cycle) => cycle.id),
//     [budgetMasterRows],
//   );
//   const [selectedCycle, setSelectedCycle] = useState(() => String(activeBudgetCycleId || ""));
//   const cycleSnapshot = origSnap[selectedCycle] || EMPTY_BUDGET_CYCLE_SNAPSHOT;
//   const activeCycleForLocation = (cycles) => {
//     const availableCycles = (Array.isArray(cycles) ? cycles : []).filter((cycle) => {
//       const status = String(cycle.status ?? cycle.cycle_status ?? "")
//         .trim().toLowerCase();
//       const archived = [true, 1, "true", "1", "yes"].includes(
//         typeof cycle.archived === "string"
//           ? cycle.archived.trim().toLowerCase()
//           : cycle.archived,
//       );
//       const hidden = [true, 1, "true", "1", "yes"].includes(
//         typeof cycle.hidden === "string"
//           ? cycle.hidden.trim().toLowerCase()
//           : cycle.hidden,
//       );
//       return ["active", "closed"].includes(status) && !archived && !hidden;
//     });
//     const activeCycles = availableCycles.filter((cycle) =>
//       String(cycle.status ?? cycle.cycle_status ?? "").trim().toLowerCase() === "active",
//     );
//     const exactCycle = activeCycles.find((cycle) =>
//       String(
//         cycle.id ??
//           cycle.appraisal_cycle_id ??
//           cycle.cycle_id ??
//           cycle.ROWID ??
//           "",
//       ) === String(activeBudgetCycleId || ""),
//     );
//     const activeForLocation =
//       exactCycle ||
//       activeCycles.find((cycle) => matchesCycleLocation(cycle, selectedLocation));
//     if (activeForLocation) return activeForLocation;
//     // Closing a cycle must not hide its Budget Distribution. If no Active
//     // cycle exists for this location, HR continues on the latest Closed cycle.
//     return availableCycles
//       .filter((cycle) =>
//         String(cycle.status ?? cycle.cycle_status ?? "").trim().toLowerCase() === "closed" &&
//         matchesCycleLocation(cycle, selectedLocation) &&
//         budgetMasterRows.some((row) =>
//           String(row.appraisal_cycle_id || "") === String(
//             cycle.id ?? cycle.appraisal_cycle_id ?? cycle.cycle_id ?? cycle.ROWID ?? "",
//           ),
//         ),
//       )
//       .sort((left, right) =>
//         String(right.updated_at || right.modified_time || right.created_at || right.ROWID || "")
//           .localeCompare(String(left.updated_at || left.modified_time || left.created_at || left.ROWID || "")),
//       )[0] || null;
//   };
//   const selectedMaster =
//     budgetMasterRows.find(
//       (row) => String(row.appraisal_cycle_id) === String(selectedCycle),
//     ) || null;


//   // Keep the provider's cycle ID for all budget calculations, but resolve
//   // its display name from Cycle Master so the card never exposes a raw ID.
//   useEffect(() => {
//     let mounted = true;
//     if (activeBudgetCycleId) {
//       const cycleId = String(activeBudgetCycleId);
//       const master = budgetMasterRows.find(
//         (row) => String(row.appraisal_cycle_id || "") === cycleId,
//       );
//       const fallbackName = String(
//         master?.appraisal_cycle_name || master?.cycle_name || "",
//       );

//       setActiveCycle({
//         id: cycleId,
//         appraisal_cycle_id: cycleId,
//         name: fallbackName || "Loading cycle name…",
//         status: "Active",
//       });
//       setSelectedCycle(cycleId);
//       setCycleLoading(!fallbackName);

//       payrollCycleRequest("cycles")
//         .then((cycles) => {
//           if (!mounted) return;
//           const matchingCycle = (Array.isArray(cycles) ? cycles : []).find(
//             (cycle) =>
//               String(
//                 cycle.id ??
//                   cycle.appraisal_cycle_id ??
//                   cycle.cycle_id ??
//                   cycle.ROWID ??
//                   "",
//               ) === cycleId,
//           );
//           if (!matchingCycle) return;

//           const cycleName = String(
//             matchingCycle.name ||
//               matchingCycle.cycle_name ||
//               matchingCycle.appraisal_cycle_name ||
//               matchingCycle.label ||
//               fallbackName ||
//               "Unknown cycle",
//           );
//           setActiveCycle({
//             ...matchingCycle,
//             id: cycleId,
//             appraisal_cycle_id: cycleId,
//             name: cycleName,
//           });
//         })
//         .catch((cycleError) => {
//           console.error("Failed to resolve Budget Master cycle name:", cycleError);
//           if (mounted && !fallbackName) {
//             setActiveCycle((current) =>
//               current ? { ...current, name: "Unknown cycle" } : current,
//             );
//           }
//         })
//         .finally(() => {
//           if (mounted) setCycleLoading(false);
//         });

//       return () => {
//         mounted = false;
//       };
//     }

//     setActiveCycle(null);
//     setSelectedCycle("");
//     setCycleLoading(true);
//     payrollCycleRequest("cycles")
//       .then((cycles) => {
//         if (!mounted) return;
//         const selected = activeCycleForLocation(cycles);
//         setActiveCycle(selected);
//         setSelectedCycle(String(selected?.id ?? selected?.appraisal_cycle_id ?? selected?.cycle_id ?? selected?.ROWID ?? ""));
//       })
//       .catch((cycleError) => {
//         console.error("Failed to load active appraisal cycle:", cycleError);
//         if (mounted) setActiveCycle(null);
//       })
//       .finally(() => {
//         if (mounted) setCycleLoading(false);
//       });
//     return () => {
//       mounted = false;
//     };
//   }, [selectedLocation, activeBudgetCycleId, budgetMasterRows]);

//   useEffect(() => {
//     const refreshActiveCycle = () => {
//       setActiveCycle(null);
//       setSelectedCycle("");
//       setCycleLoading(true);
//       payrollCycleRequest("cycles")
//         .then((cycles) => {
//           const selected = activeCycleForLocation(cycles);
//           setActiveCycle(selected);
//           setSelectedCycle(String(selected?.id ?? selected?.appraisal_cycle_id ?? selected?.cycle_id ?? selected?.ROWID ?? ""));
//         })
//         .catch(() => setActiveCycle(null))
//         .finally(() => setCycleLoading(false));
//     };
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:cycle-updated", refreshActiveCycle);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:cycle-updated",
//           refreshActiveCycle,
//         );
//       }
//     };
//   }, [selectedLocation, activeBudgetCycleId]);
//   useEffect(() => {
//     if (!selectedCycle) {
//       setRows([]);
//       setOrgPct("");
//       return;
//     }

//     const employeeDirectoryByAlias = new Map();
//     [...(Array.isArray(employeeRows) ? employeeRows : []), ...(Array.isArray(dashboardRows) ? dashboardRows : [])].forEach((employee) => {
//       [
//         employee?.row_id,
//         employee?.ROWID,
//         employee?.emp_id,
//         employee?.employee_id,
//         employee?.name,
//         employee?.employee_name,
//         employee?.emp_name,
//         employee?.email,
//         employee?.email_id,
//       ].forEach((alias) => {
//         const aliasKey = normalizeOwnerKey(alias);
//         if (aliasKey && !employeeDirectoryByAlias.has(aliasKey)) {
//           employeeDirectoryByAlias.set(aliasKey, employee);
//         }
//       });
//     });
//     const splitOwner = (raw) => {
//       const text = String(raw || "").trim();
//       const separator = text.indexOf(" - ");
//       const rawId = separator > 0 ? text.slice(0, separator).trim() : "";
//       const hasIdPrefix = Boolean(rawId && /^[a-z]*[0-9]+$/i.test(rawId));
//       return {
//         text,
//         rawId: hasIdPrefix ? rawId : "",
//         rawName: hasIdPrefix ? text.slice(separator + 3).trim() : text,
//       };
//     };
//     const findEmployee = (raw) => {
//       const { text, rawId, rawName } = splitOwner(raw);
//       if (!text) return null;
//       return employeeDirectoryByAlias.get(normalizeOwnerKey(text)) ||
//         employeeDirectoryByAlias.get(normalizeOwnerKey(rawId)) ||
//         employeeDirectoryByAlias.get(normalizeOwnerKey(rawName)) ||
//         null;
//     };
//     const canonicalOwnerKeyFast = (raw) => {
//       const { text, rawId } = splitOwner(raw);
//       if (!text) return "";
//       const matched = findEmployee(text);
//       if (matched) {
//         const id = String(matched.emp_id || matched.employee_id || "").trim();
//         const name = String(matched.name || matched.employee_name || matched.emp_name || "").trim();
//         return normalizeOwnerKey(id || name || text);
//       }
//       return normalizeOwnerKey(rawId || text);
//     };
//     const ownerNameFast = (raw) => {
//       const { text, rawId, rawName } = splitOwner(raw);
//       if (!text) return "Unassigned";
//       const matched = findEmployee(text);
//       if (matched) {
//         const id = String(matched.emp_id || matched.employee_id || "").trim();
//         const name = String(matched.name || matched.employee_name || matched.emp_name || "").trim();
//         return id && name ? id + " - " + name : name || id || text;
//       }
//       return rawId ? rawId + " - " + rawName : text;
//     };

//     const employeeCounts = new Map();
//     const employeeBases = new Map();
//     const countedEligibleEmployees = new Set();
//     const ownerValues = new Map();
//     const techOwnerByAlias = new Map();
//     // Canonical Tech-Ed identity always comes from the Appraisal_Sheet-derived
//     // roster returned by the API. Map the Employee_Master ROWID, employee ID,
//     // display label and name to one stable employee-ID key.
//     (Array.isArray(techEdOwners) ? techEdOwners : []).forEach((item) => {
//       const label = String(item?.assignment || "").trim();
//       const id = String(item?.employee_id || "").trim();
//       const rowId = String(item?.row_id || item?.ROWID || "").trim();
//       const key = normalizeOwnerKey(id || label);
//       if (!key) return;
//       // Resolve an ID-only Tech-Ed entry back to Employee_Master for display.
//       const displayName =
//         String(item?.name || "").trim() ||
//         ownerNameFast(label || id || rowId);
//       const displayLabel =
//         label.includes(" - ")
//           ? label
//           : id && displayName
//             ? id + " - " + displayName
//             : label || id || displayName || rowId;
//       ownerValues.set(key, displayLabel);
//       [id, label, rowId, item?.name, displayName]
//         .filter(Boolean)
//         .forEach((alias) => {
//           techOwnerByAlias.set(normalizeOwnerKey(alias), key);
//         });
//     });
//     // Register owners from the active Appraisal Sheet as well. The HR
//     // allocation list must not depend on the supplementary directory being
//     // complete for every employee in this cycle.
//     (Array.isArray(dashboardRows) ? dashboardRows : []).forEach((employee) => {
//       const assignment = String(
//         employee.appraiserTechED ||
//           employee.appraiser_tech_ed_appraisal_sheet ||
//           employee.appraiser_tech_ed ||
//           employee.appraiser_tech_ed_id ||
//           "",
//       ).trim();
//       if (!assignment) return;
//       const key = canonicalOwnerKeyFast(assignment);
//       if (!key) return;
//       const label = ownerNameFast(assignment) || assignment;
//       if (!ownerValues.has(key)) ownerValues.set(key, label);
//       [assignment, key, label].forEach((alias) => {
//         techOwnerByAlias.set(normalizeOwnerKey(alias), key);
//       });
//     });
//     // Keep the "EMP ID - Name" label. If a refresh only has the bare ID (for
//     // example the directory has not loaded yet), recover the name from the
//     // employee directory / Appraisal Sheet rows or from the last good label.
//     const hasPersonName = (text) => /\S\s-\s\S/.test(String(text || ""));
//     const nameById = new Map();
//     const idByName = new Map();
//     [
//       ...(Array.isArray(employeeRows) ? employeeRows : []),
//       ...(Array.isArray(dashboardRows) ? dashboardRows : []),
//     ].forEach((person) => {
//       const pid = String(
//         person?.emp_id || person?.employee_id || person?.empId || "",
//       ).trim();
//       const pname = String(
//         person?.name || person?.employee_name || person?.emp_name || "",
//       ).trim();
//       if (pid && pname) {
//         nameById.set(normalizeOwnerKey(pid), pname);
//         idByName.set(normalizeOwnerKey(pname), pid);
//       }
//     });
//     const labelCache = ownerLabelCache.current;
//     ownerValues.forEach((label, key) => {
//       let next = String(label || "").trim();
//       // Bare ID -> "ID - Name"
//       if (!hasPersonName(next)) {
//         const found =
//           nameById.get(key) || nameById.get(normalizeOwnerKey(next));
//         if (found && next && normalizeOwnerKey(found) !== normalizeOwnerKey(next))
//           next = next + " - " + found;
//       }
//       // Bare name -> "ID - Name"
//       if (!hasPersonName(next)) {
//         const pid = idByName.get(normalizeOwnerKey(next));
//         if (pid && next) next = pid + " - " + next;
//       }
//       // Still incomplete: use the last good label (found by id or by name).
//       if (!hasPersonName(next)) {
//         const cached =
//           labelCache.get(key) || labelCache.get(normalizeOwnerKey(next));
//         if (cached) next = cached;
//       }
//       if (hasPersonName(next)) {
//         const m = next.match(/^(.+?)\s+-\s+(.+)$/);
//         [key, normalizeOwnerKey(next), m && normalizeOwnerKey(m[1]), m && normalizeOwnerKey(m[2])]
//           .filter(Boolean)
//           .forEach((k) => labelCache.set(k, next));
//       }
//       ownerValues.set(key, next);
//     });
//     const resolveTechOwnerKey = (raw) => {
//       const text = String(raw || "").trim();
//       if (!text) return "";
//       const pair = text.match(/^([a-z]*\\d+)\\s*-\\s*(.+)$/i);
//       const candidates = [text, pair?.[1], pair?.[2]].filter(Boolean);
//       for (const candidate of candidates) {
//         const resolved = techOwnerByAlias.get(normalizeOwnerKey(candidate));
//         if (resolved) return resolved;
//       }
//       return canonicalOwnerKeyFast(text);
//     };
//     // Full current-cycle Appraisal Sheet roster for this location. A Tech-ED
//     // with no employee here must not appear in Budget Master, even if a stale
//     // Budget_Distribution row still exists from another location.
//     // dashboardRows are the active, location-filtered Appraisal Sheet rows.
//     // Do not require the supplementary budget roster's in_appraisal_sheet flag:
//     // older API responses omit it, which hid every Tech-Ed in HR's table.
//     const locationTeamCounts = new Map();
//     (Array.isArray(dashboardRows) ? dashboardRows : []).forEach((employee) => {
//       const assignedTechEd =
//         employee.appraiserTechED ||
//         employee.appraiser_tech_ed_appraisal_sheet ||
//         employee.appraiser_tech_ed ||
//         employee.appraiser_tech_ed_id ||
//         "";
//       const key = resolveTechOwnerKey(assignedTechEd);
//       if (key) locationTeamCounts.set(key, (locationTeamCounts.get(key) || 0) + 1);
//     });
//     // Same rule as DashboardOverview: Active + Eligible rows, grouped by
//     // the Appraisal Sheet Tech-Ed assignment.
//     const dashboardCurrentCounts = new Map();
//     dashboardRows.forEach((employee) => {
//       if (
//         String(employee.status || "")
//           .trim()
//           .toLowerCase() !== "active" ||
//         String(employee.eligibility || "")
//           .trim()
//           .toLowerCase() !== "eligible"
//       )
//         return;
//       const key = resolveTechOwnerKey(employee.appraiserTechED || "");
//       if (key)
//         dashboardCurrentCounts.set(
//           key,
//           (dashboardCurrentCounts.get(key) || 0) + 1,
//         );
//     });
//     (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
//       const assignedOwner = employee.appraiser_tech_ed_appraisal_sheet || "";
//       const key = resolveTechOwnerKey(assignedOwner);
//       if (!key) return;
//       // Budget headcount follows appraisal eligibility, not the total Employee
//       // Master roster. Keep status and eligibility independent when both exist.
//       const eligibility = String(
//         [
//           employee.eligibility,
//           employee.eligible_status,
//           employee.eligibility_status,
//           employee.eligible,
//         ].find(
//           (value) =>
//             value !== null &&
//             value !== undefined &&
//             String(value).trim() !== "",
//         ) ?? "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       // Budget headcount includes employees only when BOTH Employee Master
//       // conditions are satisfied: Active status and Eligible eligibility.
//       const status = String(
//         employee.emp_status ??
//           employee.status ??
//           employee.employee_status ??
//           "",
//       )
//         .trim()
//         .toLowerCase();
//       const isActive = status === "active";
//       const isEligible = ["eligible", "yes", "true", "1"].includes(eligibility);
//       const inAppraisalSheet =
//         employee.in_appraisal_sheet === true ||
//         String(employee.in_appraisal_sheet ?? "")
//           .trim()
//           .toLowerCase() === "true" ||
//         String(employee.in_appraisal_sheet ?? "").trim() === "1";
//       const eligible = isActive && isEligible && inAppraisalSheet;

//       const employeeId = normalizeOwnerKey(
//         employee.emp_id ||
//           employee.employee_id ||
//           employee.employeeId ||
//           employee.employee_id_text ||
//           "",
//       );
//       const employeeCountKey =
//         key +
//         "::" +
//         (employeeId ||
//           normalizeOwnerKey(
//             employee.row_id || employee.ROWID || employee.id || "",
//           ));
//       if (eligible && !countedEligibleEmployees.has(employeeCountKey)) {
//         employeeCounts.set(key, (employeeCounts.get(key) || 0) + 1);
//         countedEligibleEmployees.add(employeeCountKey);
//       }

//       // Budget Master must use the prior-year expense base calculated by the
//       // Budget Master API (previous base pay + previous hike/PB/RB/JB).
//       // Do not rebuild it from current annual pay + allocated PB.
//       const serverBase = employee.budget_base ?? employee.budgetBase;
//       const hasServerBase =
//         serverBase !== null &&
//         serverBase !== undefined &&
//         String(serverBase).trim() !== "";
//       const base = hasServerBase
//         ? amount(serverBase)
//         : amount(
//             employee.previous_year_base_pay ??
//               employee.previousYearBasePay ??
//               employee.last_year_base_pay ??
//               employee.lastYearBasePay ??
//               employee.previous_annual_base_pay,
//           ) +
//           amount(
//             employee.previous_year_hike_amount ??
//               employee.previousYearHikeAmount ??
//               employee.previous_hike_amount ??
//               employee.last_year_hike_amount,
//           ) +
//           amount(
//             employee.previous_year_performance_bonus ??
//               employee.previous_year_pb ??
//               employee.previous_pb ??
//               employee.pb_to_be_paid ??
//               employee.pbToBePaid,
//           ) +
//           amount(
//             employee.previous_year_retention_bonus ??
//               employee.previous_year_rb ??
//               employee.previous_rb ??
//               employee.rb_to_be_paid ??
//               employee.rbToBePaid,
//           ) +
//           amount(
//             employee.previous_year_joining_bonus ??
//               employee.previous_year_jb ??
//               employee.previous_joining_bonus ??
//               employee.joining_bonus_previous_year,
//           );
//       // Only eligible, active employees contribute to fallback team bases.
//       if (eligible)
//         employeeBases.set(key, (employeeBases.get(key) || 0) + base);
//     });

//     const nextRows = [];
//     const nextRowByKey = new Map();
//     const seenOwners = new Set();
//     (Array.isArray(budgetDistributionRows) ? budgetDistributionRows : [])
//       .filter(
//         (row) =>
//           Boolean(selectedCycle) &&
//           String(row.appraisal_cycle_id) === String(selectedCycle),
//       )
//       .forEach((row) => {
//         const owner = row.appraiser_tech_ed_id || "";
//         const key = resolveTechOwnerKey(owner);
//         if (!key || !ownerValues.has(key) || !(locationTeamCounts.get(key) > 0)) return;
//         // Multiple legacy records may point to the same Tech-Ed using ROWID,
//         // employee ID, or label. Keep one display row per canonical roster key.
//         if (seenOwners.has(key)) {
//           const existing = nextRowByKey.get(key);
//           if (existing) {
//             existing.pct = amount(row.percentage);
//             existing.base =
//               row.budget_base !== null &&
//               row.budget_base !== undefined &&
//               String(row.budget_base).trim() !== ""
//                 ? amount(row.budget_base)
//                 : existing.base;
//             existing.pctSet =
//               row.percentage !== null &&
//               row.percentage !== undefined &&
//               String(row.percentage).trim() !== "";
//             Object.assign(
//               existing,
//               deriveRowBudgets(
//                 existing.base,
//                 existing.pct,
//                 existing.pctSet,
//                 amount(row.calculated_budget),
//               ),
//             );
//             const currentCountValue = dashboardCurrentCounts.get(key) || 0;
//             const liveCount =
//               currentCountValue !== null &&
//               currentCountValue !== undefined &&
//               String(currentCountValue).trim() !== ""
//                 ? amount(currentCountValue)
//                 : employeeCounts.get(key) || 0;
//             const originalCountValue = row.original_headcount;
//             const savedCount = cycleSnapshot.teCount?.[key];
//             const legacyCount = row.headcount;
//             const hasApiCount =
//               originalCountValue !== null &&
//               originalCountValue !== undefined &&
//               String(originalCountValue).trim() !== "" &&
//               (amount(originalCountValue) > 0 || liveCount === 0);
//             const hasLegacyCount =
//               legacyCount !== null &&
//               legacyCount !== undefined &&
//               String(legacyCount).trim() !== "" &&
//               Number(legacyCount) > 0;
//             const hasLocalCount =
//               savedCount !== null &&
//               savedCount !== undefined &&
//               Number.isFinite(Number(savedCount)) &&
//               (Number(savedCount) > 0 || liveCount === 0);
//             // If a previous bad frontend snapshot stored today's live count,
//             // recover the older baseline from the legacy headcount field.
//             const localLooksLikeLive =
//               hasLocalCount && Number(savedCount) === liveCount;
//             const useLegacyMigration =
//               !hasApiCount &&
//               hasLegacyCount &&
//               (!hasLocalCount || localLooksLikeLive) &&
//               Number(legacyCount) !== liveCount;
//             // The persisted Budget Master value is authoritative. Browser
//             // snapshots are only a fallback for legacy schemas without the
//             // dedicated original_headcount field; otherwise stale local values
//             // can keep showing 5 after HR has corrected the table to 112.
//             existing.team0 = hasApiCount
//               ? amount(originalCountValue)
//               : useLegacyMigration
//                 ? amount(legacyCount)
//                 : hasLocalCount
//                   ? amount(savedCount)
//                   : existing.originalCountIsSet
//                     ? existing.team0
//                     : existing.team0 > 0
//                       ? existing.team0
//                       : 0;
//             existing.originalCountIsSet = Boolean(
//               existing.originalCountIsSet ||
//               hasApiCount ||
//               hasLegacyCount ||
//               hasLocalCount,
//             );
//             existing.originalCountNeedsMigration = useLegacyMigration;
//             existing.team = liveCount;
//             existing.id = row.id || existing.id;
//           }
//           return;
//         }
//         const calculated = amount(row.calculated_budget);
//         const assignedCount = employeeCounts.get(key) || 0;
//         // Current Count always follows the live Appraisal Sheet roster.
//         const currentCountValue = dashboardCurrentCounts.get(key) || 0;
//         const currentCount =
//           currentCountValue !== null &&
//           currentCountValue !== undefined &&
//           String(currentCountValue).trim() !== ""
//             ? amount(currentCountValue)
//             : assignedCount;
//         const originalCountValue = row.original_headcount;
//         const savedCount = cycleSnapshot.teCount?.[key];
//         const legacyCount = row.headcount;
//         const hasApiCount =
//           originalCountValue !== null &&
//           originalCountValue !== undefined &&
//           String(originalCountValue).trim() !== "" &&
//           (amount(originalCountValue) > 0 || currentCount === 0);
//         const hasLegacyCount =
//           legacyCount !== null &&
//           legacyCount !== undefined &&
//           String(legacyCount).trim() !== "" &&
//           Number(legacyCount) > 0;
//         const hasLocalCount =
//           savedCount !== null &&
//           savedCount !== undefined &&
//           Number.isFinite(Number(savedCount)) &&
//           (Number(savedCount) > 0 || currentCount === 0);
//         const localLooksLikeLive =
//           hasLocalCount && Number(savedCount) === currentCount;
//         const useLegacyMigration =
//           !hasApiCount &&
//           hasLegacyCount &&
//           (!hasLocalCount || localLooksLikeLive) &&
//           Number(legacyCount) !== currentCount;
//         const originalCountIsSet =
//           hasApiCount || hasLegacyCount || hasLocalCount;
//         // Prefer the persisted Budget Master Original Count over browser
//         // localStorage snapshots. This lets an HR correction (e.g. 5 -> 112)
//         // appear consistently on every device/login instead of being masked by
//         // an older local snapshot.
//         const originalCount = hasApiCount
//           ? amount(originalCountValue)
//           : useLegacyMigration
//             ? amount(legacyCount)
//             : hasLocalCount
//               ? amount(savedCount)
//               : // Nothing saved anywhere yet: seed from today's count at first allocation.
//                 row.percentage !== null &&
//                   row.percentage !== undefined &&
//                   String(row.percentage).trim() !== ""
//                 ? currentCount
//                 : 0;
//         const storedBase =
//           row.budget_base !== null &&
//           row.budget_base !== undefined &&
//           String(row.budget_base).trim() !== ""
//             ? amount(row.budget_base)
//             : null;
//         const rowPctSet =
//           row.percentage !== null &&
//           row.percentage !== undefined &&
//           String(row.percentage).trim() !== "";
//         const rowBase =
//           storedBase !== null
//             ? storedBase
//             : employeeBases.get(key) ||
//               (Number(row.percentage)
//                 ? (calculated * 100) / Number(row.percentage)
//                 : calculated);
//         const nextRow = {
//           id: row.id || "tech-ed-" + key,
//           canonicalKey: key,
//           name: ownerValues.get(key) || ownerNameFast(owner),
//           pct: amount(row.percentage),
//           pctSet:
//             row.percentage !== null &&
//             row.percentage !== undefined &&
//             String(row.percentage).trim() !== "",
//           // budgetmasterapi calculates this base from the cycle's eligible roster;
//           // prefer it over the all-employee API roster to avoid inflating Org Base.
//           base: rowBase,
//           ...deriveRowBudgets(
//             rowBase,
//             amount(row.percentage),
//             rowPctSet,
//             calculated,
//           ),
//           team0: originalCount,
//           team: currentCount,
//           originalCountIsSet,
//           originalCountNeedsMigration: useLegacyMigration,
//           lastChanged: "—",
//         };
//         nextRows.push(nextRow);
//         nextRowByKey.set(key, nextRow);
//         seenOwners.add(key);
//       });

//     // Appraisal Sheet is the source of truth for the Tech-ED assignments.
//     // Include every assigned Tech-ED even if no Budget_Distribution row exists yet.
//     ownerValues.forEach((owner, key) => {
//       if (seenOwners.has(key) || !(locationTeamCounts.get(key) > 0)) return;
//       const label = owner;
//       const nextRow = {
//         id: "tech-ed-" + key,
//         canonicalKey: key,
//         name: label,
//         pct: amount(selectedMaster?.budget_percentage),
//         pctSet: false,
//         base: employeeBases.get(key) || 0,
//         original: selectedMaster?.budget_percentage_is_set
//           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
//           : 0,
//         updated: selectedMaster?.budget_percentage_is_set
//           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
//           : 0,
//         // This is only a provisional row; Original Count must come from the
//         // backend's first saved allocation snapshot, not today's live count.
//         team0: 0,
//         team: dashboardCurrentCounts.get(key) || 0,
//         originalCountIsSet: false,
//         lastChanged: "—",
//       };
//       nextRows.push(nextRow);
//       nextRowByKey.set(key, nextRow);
//       seenOwners.add(key);
//     });

//     nextRows.sort((a, b) => a.name.localeCompare(b.name));
//     setRows(nextRows);
//     if (selectedMaster?.budget_percentage_is_set) {
//       setOrgPct(String(Number(selectedMaster.budget_percentage)));
//     } else {
//       setOrgPct("");
//     }
//   }, [
//     budgetDistributionRows,
//     employeeRows,
//     techEdOwners,
//     dashboardRows,
//     selectedCycle,
//     selectedMaster?.budget_percentage,
//     selectedMaster?.budget_percentage_is_set,
//     cycleSnapshot,
//   ]);

//   // budgetmasterapi calculates this cycle's Org Base from the explicit
//   // Eligibility_List decisions. Prefer that authoritative total over the full
//   // employee roster or a roll-up that could omit eligible employees without a
//   // Tech-Ed assignment. Fall back to unique Tech-Ed bases only if absent.
//   const orgBaseFromRoster = useMemo(() => {
//     const savedBase = selectedMaster?.org_budget_base;
//     if (
//       savedBase !== null &&
//       savedBase !== undefined &&
//       String(savedBase).trim() !== ""
//     ) {
//       return amount(savedBase);
//     }
//     return rows.reduce((sum, row) => sum + amount(row.base), 0);
//   }, [selectedMaster?.org_budget_base, rows]);

//   const total = useMemo(
//     () =>
//       rows.reduce(
//         (s, r) => ({
//           base: s.base + r.base,
//           original: s.original + r.original,
//           updated: s.updated + r.updated,
//           team0: s.team0 + r.team0,
//           team: s.team + r.team,
//         }),
//         { base: 0, original: 0, updated: 0, team0: 0, team: 0 },
//       ),
//     [rows],
//   );

//   // The API handles legacy schemas. Never substitute a live/current count.
//   const orgOriginalCountValue = selectedMaster?.original_headcount;
//   const orgCurrentCountValue =
//     selectedMaster?.current_headcount !== null &&
//     selectedMaster?.current_headcount !== undefined &&
//     String(selectedMaster.current_headcount).trim() !== ""
//       ? selectedMaster.current_headcount
//       : total.team;
//   const orgRosterCurrentCount = useMemo(() => {
//     const ids = new Set();
//     (Array.isArray(locationEmployeeRows) ? locationEmployeeRows : []).forEach((employee) => {
//       const inSheet =
//         employee.in_appraisal_sheet === true ||
//         String(employee.in_appraisal_sheet ?? "")
//           .trim()
//           .toLowerCase() === "true" ||
//         String(employee.in_appraisal_sheet ?? "").trim() === "1";
//       const status = String(
//         employee.emp_status ??
//           employee.status ??
//           employee.employee_status ??
//           "",
//       )
//         .trim()
//         .toLowerCase();
//       const eligibility = String(
//         [
//           employee.eligibility,
//           employee.eligible_status,
//           employee.eligibility_status,
//           employee.eligible,
//         ].find(
//           (value) =>
//             value !== null &&
//             value !== undefined &&
//             String(value).trim() !== "",
//         ) ?? "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       if (
//         !inSheet ||
//         status !== "active" ||
//         !["eligible", "yes", "true", "1"].includes(eligibility)
//       )
//         return;
//       const id = normalizeOwnerKey(
//         employee.emp_id ||
//           employee.employee_id ||
//           employee.employeeId ||
//           employee.employee_id_text ||
//           "",
//       );
//       if (id) ids.add(id);
//     });
//     return ids.size;
//   }, [locationEmployeeRows]);
//   const localOrgOriginalCount = origSnap[selectedCycle]?.orgCount;
//   // The persisted Org Budget Master Original Count is authoritative;
//   // localStorage is only a fallback for older schemas without that column.
//   const orgOriginalCount =
//     orgOriginalCountValue !== null &&
//     orgOriginalCountValue !== undefined &&
//     String(orgOriginalCountValue).trim() !== ""
//       ? amount(orgOriginalCountValue)
//       : localOrgOriginalCount !== null &&
//           localOrgOriginalCount !== undefined &&
//           Number.isFinite(Number(localOrgOriginalCount))
//         ? amount(localOrgOriginalCount)
//         : total.team0;
//   const orgCurrentCount =
//     orgCurrentCountValue !== null &&
//     orgCurrentCountValue !== undefined &&
//     String(orgCurrentCountValue).trim() !== ""
//       ? amount(orgCurrentCountValue)
//       : employeeRows.length
//         ? orgRosterCurrentCount
//         : amount(total.team);

//   // Saved Tech-Ed percentages remain independent of future Org % changes.
//   const previewPct = (row) => {
//     if (Object.prototype.hasOwnProperty.call(pending, row.name))
//       return Number(pending[row.name]);
//     if (Object.prototype.hasOwnProperty.call(staged, row.name))
//       return Number(staged[row.name]);
//     // An unset Tech-Ed percentage inherits the Org % on first allocation.
//     if (!row.pctSet)
//       return orgPct !== ""
//         ? amount(orgPct)
//         : amount(selectedMaster?.budget_percentage);
//     return amount(row.pct);
//   };

//   const previewBudget = (row) => bud(row.base, previewPct(row));
//   // The API exposes org_budget_base as the LIVE eligible prior-cycle CTC sum.
//   // calculated_budget is the original budget captured on the first applied Org %;
//   // do not invalidate that snapshot just because payroll/eligibility changed later.
//   const savedOrgOriginal = snapshotBudget(
//     selectedMaster?.calculated_budget,
//     orgBaseFromRoster,
//   );
//   const orgApplied = Boolean(selectedMaster?.budget_percentage_is_set);
//   const savedOrgPct = amount(selectedMaster?.budget_percentage);
//   const orgBase = orgBaseFromRoster;
//   const effectiveOrgPct = orgPct === "" ? savedOrgPct : amount(orgPct);
//   const orgPctEntered = orgApplied || orgPct !== "";
//   // Org budget = org base x Org % / 100.
//   const previewOrgBudget = orgPctEntered ? bud(orgBase, effectiveOrgPct) : 0;
//   const savedOrgUpdated = orgApplied ? bud(orgBase, savedOrgPct) : 0;
//   // Original = snapshot from the first applied Org %.
//   const hasValidOrgSnapshot = orgApplied && savedOrgOriginal > 0;
//   const derivedOrgOriginal = hasValidOrgSnapshot
//     ? savedOrgOriginal
//     : orgApplied
//       ? savedOrgUpdated
//       : previewOrgBudget;
//   // First-marked budgets kept in this browser win over server recalculations.
//   const cycleSnap = origSnap[selectedCycle] || {};
//   const originalOrgBudget =
//     orgApplied && cycleSnap.org > 0 ? cycleSnap.org : derivedOrgOriginal;
//   const rowOriginal = (row) => {
//     const kept = cycleSnap.te && cycleSnap.te[row.canonicalKey];
//     return kept > 0 ? kept : row.original;
//   };
//   // Capture anything not yet kept (first time it is seen with a % applied).
//   useEffect(() => {
//     if (!selectedCycle || !orgApplied) return;
//     const current = origSnap[selectedCycle] || {};
//     const next = {
//       org: current.org,
//       te: { ...(current.te || {}) },
//       orgCount: current.orgCount,
//       teCount: { ...(current.teCount || {}) },
//     };
//     let changed = false;
//     if (!(next.org > 0) && derivedOrgOriginal > 0) {
//       next.org = derivedOrgOriginal;
//       changed = true;
//     }
//     // Org Original Count: freeze once (stored baseline, else today's count).
//     const orgSeed =
//       amount(selectedMaster?.original_headcount) > 0
//         ? amount(selectedMaster?.original_headcount)
//         : amount(orgCurrentCount);
//     if (!(Number(next.orgCount) > 0) && orgSeed > 0) {
//       next.orgCount = orgSeed;
//       changed = true;
//     }
//     rows.forEach((row) => {
//       if (row.pctSet && !(next.te[row.canonicalKey] > 0) && row.original > 0) {
//         next.te[row.canonicalKey] = row.original;
//         changed = true;
//       }
//       // Count snapshots are frontend-only and captured once after the first
//       // allocation. Later roster/delegation changes update Current Count only.
//       // Migrate only a known baseline. Never seed Original Count from the
//       // live team size on page load; that caused 202 -> 512 to become 512 -> 512.
//       const hasStoredCount =
//         Number.isFinite(Number(next.teCount[row.canonicalKey])) &&
//         next.teCount[row.canonicalKey] !== null &&
//         next.teCount[row.canonicalKey] !== undefined &&
//         (Number(next.teCount[row.canonicalKey]) > 0 || row.team === 0);
//       if (
//         row.pctSet &&
//         row.team0 > 0 &&
//         (row.originalCountNeedsMigration || !hasStoredCount)
//       ) {
//         next.teCount[row.canonicalKey] = amount(row.team0);
//         changed = true;
//       }
//     });
//     if (changed) {
//       const all = { ...origSnap, [selectedCycle]: next };
//       setOrigSnap(all);
//       writeOriginalSnapshots(all);
//     }
//   }, [
//     selectedCycle,
//     orgApplied,
//     derivedOrgOriginal,
//     rows,
//     orgCurrentCount,
//     origSnap,
//   ]);
//   const orgPending =
//     orgPct !== "" &&
//     !!selectedMaster &&
//     amount(orgPct) !== Number(selectedMaster.budget_percentage || 0);
//   const draftCount = rows.filter(
//     (row) =>
//       Object.prototype.hasOwnProperty.call(pending, row.name) &&
//       Number(pending[row.name]) !== Number(staged[row.name] ?? row.pct),
//   ).length;
//   const stagedCount = rows.filter(
//     (row) =>
//       Object.prototype.hasOwnProperty.call(staged, row.name) &&
//       Number(staged[row.name]) !== Number(row.pct),
//   ).length;
//   const pendingCount = draftCount + (orgPending ? 1 : 0);
//   const previewTotal = rows.reduce((s, r) => s + previewBudget(r), 0);

//   async function applyOrgPercentage() {
//     const org = Number(orgPct);
//     const cycleId = String(
//       selectedCycle ||
//         activeCycle?.id ||
//         activeCycle?.appraisal_cycle_id ||
//         activeCycle?.ROWID ||
//         "",
//     ).trim();
//     if (!cycleId) {
//       setError("Select an appraisal cycle before applying the Org %.");
//       return;
//     }
//     if (!Number.isFinite(org) || org < 0 || org > 100) {
//       setError("Enter a valid Org % between 0 and 100.");
//       return;
//     }
//     if (orgApplied && org === savedOrgPct) {
//       setError("Org % is unchanged. Enter a different % to apply.");
//       return;
//     }
//     if (draftCount || stagedCount) {
//       setError(
//         "Apply, publish, or discard Tech-ED edits before changing the organization percentage.",
//       );
//       return;
//     }
//     setSavingOrg(true);
//     setError("");
//     const orgBase = orgBaseFromRoster;
//     const originalBudget =
//       orgApplied && cycleSnap.org > 0
//         ? cycleSnap.org
//         : hasValidOrgSnapshot
//           ? savedOrgOriginal
//           : bud(orgBase, org);
//     const updatedBudget = bud(orgBase, org);
//     const previousOrgPct = amount(selectedMaster?.budget_percentage);
//     // "Before" = the Org budget currently in force (base x last saved %), not the
//     // figure stored by the server, which may still use the older formula.
//     const previousOrgBudget = orgApplied ? savedOrgUpdated : 0;
//     const actor = String(
//       currentUser.name || currentUser.email || "Unknown user",
//     );
//     const reason =
//       String(orgReason || "").trim() || "Org budget percentage updated";
//     try {
//       await updateBudget(
//         selectedMaster?.id || "",
//         {
//           appraisal_cycle_id: cycleId,
//           budget_percentage: org,
//           org_budget_base: orgBase,
//           calculated_budget: originalBudget,
//           applied_budget: updatedBudget,
//           budget_utilized: amount(selectedMaster?.budget_utilized),
//         },
//         "master",
//         false,
//       );
//       recordBudgetAudit("org", [
//         {
//           date: new Date().toISOString().slice(0, 10),
//           time: new Date().toLocaleTimeString(),
//           owner: "Org",
//           from: orgApplied ? previousOrgPct : null,
//           to: org,
//           before: orgApplied ? previousOrgBudget : null,
//           after: updatedBudget,
//           by: actor,
//           reason,
//           cycleId,
//         },
//       ]);

//       // Update inherited Tech-Ed rows only. A separately configured override must
//       // remain untouched when HR changes the organization default.
//       const inheritedRows = rows.filter(
//         (row) =>
//           !row.pctSet || Math.abs(amount(row.pct) - previousOrgPct) < 0.0001,
//       );
//       await Promise.all(
//         inheritedRows.map((row) =>
//           updateBudget(
//             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
//             {
//               appraisal_cycle_id: cycleId,
//               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
//                 .trim()
//                 .split(/\s+-\s+/)[0]
//                 .slice(0, 20),
//               percentage: org,
//               budget_base: row.base,
//               calculated_budget: rowOriginal(row) || bud(row.base, org),
//               applied_budget: bud(row.base, org),
//             },
//             "distribution",
//             false,
//           ),
//         ),
//       );
//       await reloadBudget();
//       setOrgReason("");
//     } catch (saveError) {
//       setError(
//         saveError.message || "Org % and appraisal cycle could not be saved.",
//       );
//     } finally {
//       setSavingOrg(false);
//     }
//   }

//   function setRowPct(name, value) {
//     setPending((p) => ({ ...p, [name]: value }));
//   }

//   // "% for all": drive every Tech-Ed row's pending percentage from one field.
//   // Rows that already sit at that percentage are left alone.
//   function applyPctToAll(value) {
//     setAllPct(value);
//     if (value === "") {
//       setPending({});
//       return;
//     }
//     const next = {};
//     rows.forEach((row) => {
//       if (Number(value) !== Number(staged[row.name] ?? row.pct))
//         next[row.name] = value;
//     });
//     setPending(next);
//   }

//   function resetRow(name) {
//     const value = orgPct;
//     const row = rows.find((r) => r.name === name);
//     if (Number(value) === row?.pct) {
//       setPending((p) => {
//         const n = { ...p };
//         delete n[name];
//         return n;
//       });
//       setOverrides((o) => {
//         const n = { ...o };
//         delete n[name];
//         return n;
//       });
//     } else {
//       setPending((p) => ({ ...p, [name]: value }));
//     }
//   }

//   function discard() {
//     setPending({});
//     setStaged({});
//     setStagedReasons({});
//     setRowReasons({});
//     setAllPct("");
//     setError("");
//   }

//   // apply()          -> "Apply all": stage every pending Tech-Ed edit.
//   // apply("<name>")  -> row "Update": stage just that Tech-Ed's edit.
//   async function apply(onlyName) {
//     const target = typeof onlyName === "string" ? onlyName : null;
//     if (
//       !draftCount ||
//       (target && !Object.prototype.hasOwnProperty.call(pending, target))
//     ) {
//       setError(
//         "Make a Tech-ED percentage change before selecting Apply changes.",
//       );
//       return;
//     }
//     const invalid = rows.find((row) => {
//       const value = previewPct(row);
//       return !Number.isFinite(value) || value < 0 || value > 100;
//     });
//     if (invalid) {
//       setError(
//         "Not applied. " +
//           invalid.name +
//           ": enter a valid percentage between 0 and 100.",
//       );
//       return;
//     }

//     const org =
//       orgPct !== ""
//         ? amount(orgPct)
//         : amount(selectedMaster?.budget_percentage);
//     const available = bud(orgBaseFromRoster, org);
//     if (previewTotal > available + 0.5) {
//       setError(
//         "Not applied. Tech-ED Updated Budgets total " +
//           money(previewTotal) +
//           ", which exceeds the Org Updated Budget of " +
//           money(available) +
//           ". Reduce one or more Tech-ED percentages.",
//       );
//       return;
//     }

//     const updates = rows.filter(
//       (row) =>
//         Object.prototype.hasOwnProperty.call(pending, row.name) &&
//         (!target || row.name === target),
//     );
//     const reasonFor = (row) =>
//       String(rowReasons[row.name] || "").trim() ||
//       (Number(pending[row.name]) === org ? "Reset to org %" : "Override");
//     setStaged((previous) => {
//       const next = { ...previous };
//       updates.forEach((row) => {
//         next[row.name] = Number(pending[row.name]);
//       });
//       return next;
//     });
//     setStagedReasons((previous) => {
//       const next = { ...previous };
//       updates.forEach((row) => {
//         next[row.name] = reasonFor(row);
//       });
//       return next;
//     });
//     setPending((previous) => {
//       if (!target) return {};
//       const next = { ...previous };
//       delete next[target];
//       return next;
//     });
//     setRowReasons((previous) => {
//       if (!target) return {};
//       const next = { ...previous };
//       delete next[target];
//       return next;
//     });
//     if (!target) setAllPct("");
//     setError("");
//     // Apply is intentionally a staging step; the database changes only on Publish.
//     // Reload server data after Apply as requested, without dropping the staged preview.
//     await reloadBudget();
//   }

//   // publishChanges()          -> "Publish all": publish every staged Tech-Ed edit.
//   // publishChanges("<name>")  -> row "Publish": publish just that Tech-Ed's edit.
//   async function publishChanges(onlyName) {
//     const target = typeof onlyName === "string" ? onlyName : null;
//     if (!stagedCount) {
//       setError("Apply at least one percentage change before publishing.");
//       return;
//     }
//     if (
//       target
//         ? Object.prototype.hasOwnProperty.call(pending, target)
//         : draftCount
//     ) {
//       setError("Apply pending edits before publishing staged changes.");
//       return;
//     }
//     const cycleId = String(
//       selectedCycle ||
//         activeCycle?.id ||
//         activeCycle?.appraisal_cycle_id ||
//         activeCycle?.ROWID ||
//         "",
//     ).trim();
//     if (!cycleId) {
//       setError("Select an appraisal cycle before publishing budget changes.");
//       return;
//     }
//     setSavingOrg(true);
//     setError("");
//     try {
//       const toPublish = rows.filter(
//         (row) =>
//           Object.prototype.hasOwnProperty.call(staged, row.name) &&
//           (!target || row.name === target),
//       );
//       const actor = String(
//         currentUser.name || currentUser.email || "Unknown user",
//       );
//       const publishedAt = new Date();
//       await Promise.all(
//         toPublish.map((row) => {
//           const pct = Number(staged[row.name]);
//           const budget = bud(row.base, pct);
//           return updateBudget(
//             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
//             {
//               appraisal_cycle_id: cycleId,
//               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
//                 .trim()
//                 .split(/\\s+-\\s+/)[0]
//                 .slice(0, 20),
//               percentage: pct,
//               budget_base: row.base,
//               calculated_budget: String(row.id || "").startsWith("tech-ed-")
//                 ? budget
//                 : rowOriginal(row) || budget,
//               applied_budget: budget,
//               change_reason:
//                 stagedReasons[row.name] || "Budget percentage published",
//             },
//             "distribution",
//             false,
//           );
//         }),
//       );
//       recordBudgetAudit(
//         "techEd",
//         toPublish.map((row) => {
//           const pct = Number(staged[row.name]);
//           return {
//             date: publishedAt.toISOString().slice(0, 10),
//             time: publishedAt.toLocaleTimeString(),
//             owner: row.name,
//             // First % for this Tech ED has no "old" value.
//             from: row.pctSet ? amount(row.pct) : null,
//             to: pct,
//             before: row.pctSet ? bud(row.base, row.pct) : null,
//             after: bud(row.base, pct),
//             by: actor,
//             reason: stagedReasons[row.name] || "Budget percentage published",
//             cycleId,
//           };
//         }),
//       );
//       await reloadBudget();
//       setOverrides((previous) => {
//         const next = { ...previous };
//         toPublish.forEach((row) => {
//           if (
//             Number(staged[row.name]) ===
//             amount(orgPct !== "" ? orgPct : selectedMaster?.budget_percentage)
//           )
//             delete next[row.name];
//           else next[row.name] = true;
//         });
//         return next;
//       });
//       if (target) {
//         setStaged((previous) => {
//           const next = { ...previous };
//           delete next[target];
//           return next;
//         });
//         setStagedReasons((previous) => {
//           const next = { ...previous };
//           delete next[target];
//           return next;
//         });
//       } else {
//         setStaged({});
//         setStagedReasons({});
//         setPending({});
//         setRowReasons({});
//         setAllPct("");
//       }
//       setError("");
//     } catch (saveError) {
//       setError(saveError.message || "Budget changes could not be published.");
//     } finally {
//       setSavingOrg(false);
//     }
//   }

//   // Updated = the saved Org budget; a pending Org % shows as "After pending".
//   const displayedOrgUpdated = savedOrgUpdated;
//   // Column definitions for the shared header filter (same icon + popup as
//   // Employee Master) and the per-column resize.
//   const blankable = (v) =>
//     v === "" || v === null || v === undefined || !Number.isFinite(Number(v))
//       ? ""
//       : Number(v);
//   const hrColsAll = [
//     { key: "name", label: "Tech-ED", kind: "text", get: (r) => String(r.name || "") },
//     { key: "base", label: "Budget Base", kind: "number", num: true, get: (r) => blankable(r.base) },
//     { key: "pct", label: "% Applied", kind: "number", get: (r) => blankable(previewPct(r)) },
//     { key: "original", label: "Original", kind: "number", num: true, get: (r) => blankable(rowOriginal(r)) },
//     { key: "updated", label: "Updated", kind: "number", num: true, get: (r) => blankable(r.updated) },
//     { key: "origCount", label: "Original Count", kind: "number", num: true, get: (r) => blankable(r.team0) },
//     { key: "curCount", label: "Current Count", kind: "number", num: true, get: (r) => blankable(r.team) },
//   ];
//   const hrCols = hrColsAll.filter(
//     (c) =>
//       !(c.key === "pct" && pctHidden) &&
//       !(c.key === "updated" && updatedHidden) &&
//       !((c.key === "origCount" || c.key === "curCount") && teamHidden),
//   );
//   const visibleColCount = hrCols.length + (reasonHidden ? 0 : 1) + 2;
//   const tf = useTableFilters(rows, hrCols);
//   const rz = useColumnResize(HR_W);
//   const hrKeys = [...hrCols.map((c) => c.key), ...(reasonHidden ? [] : ["reason"]), "update", "last"];
//   const visibleRows = tf.rows;
//   const visibleTotal = visibleRows.reduce(
//     (s2, r) => ({
//       base: s2.base + r.base,
//       budget: s2.budget + previewBudget(r),
//       original: s2.original + rowOriginal(r),
//       updated: s2.updated + r.updated,
//       team0: s2.team0 + r.team0,
//       team: s2.team + r.team,
//     }),
//     { base: 0, budget: 0, original: 0, updated: 0, team0: 0, team: 0 },
//   );
//   const displayedUtilized = amount(
//     selectedMaster?.budget_utilized ?? selectedMaster?.total_utilization,
//   );
//   // Allotted = Tech ED budgets already applied (saved or applied-not-published).
//   const appliedTotal = rows.reduce((sum, row) => {
//     const appliedPct = Object.prototype.hasOwnProperty.call(staged, row.name)
//       ? Number(staged[row.name])
//       : row.pctSet
//         ? amount(row.pct)
//         : 0;
//     return sum + bud(row.base, appliedPct);
//   }, 0);
//   const availableAfterAllocation =
//     (orgPending ? previewOrgBudget : displayedOrgUpdated) - previewTotal;

//   // Presentation-only flags. The Tech-Ed list is shown once an Org % has been saved.
//   const cycleLabel = cycleLoading
//     ? "Loading…"
//     : activeCycle?.name ||
//       selectedMaster?.appraisal_cycle_name ||
//       "No active cycle";

//   const notPublishedCount = rows.filter((row) => !row.pctSet).length;
//   const stripMessage = orgPending
//     ? "Org % change not applied yet (use Apply org %)"
//     : draftCount
//       ? draftCount + " pending change" + (draftCount > 1 ? "s" : "")
//       : "No pending changes";

//   return (
//     <div className="bm-root">
//       <style>{BUDGET_MASTER_CSS}</style>
//       <div className="bm-sheet">
//         {budgetError || budgetWarning ? (
//           <div role="alert" className="bm-alert bm-alert-warning">
//             {budgetError ? (
//               <div>
//                 <b>Budget data could not be loaded:</b> {budgetError}
//               </div>
//             ) : null}
//             {budgetWarning ? (
//               <div>
//                 <b>Budget base:</b> {budgetWarning}
//               </div>
//             ) : null}
//           </div>
//         ) : null}
//         {error ? (
//           <div role="alert" className="bm-alert bm-alert-error">
//             <span>{error}</span>
//             <button type="button" onClick={() => setError("")}>
//               Dismiss ×
//             </button>
//           </div>
//         ) : null}

//         <div className="bm-pans">
//           <div className="bm-pan">
//             <div className="bm-pan-head">
//               <b>Org Budget</b>
//               <span className="bm-mut">
//                 Cycle: <b>{cycleLabel}</b>
//               </span>
//             </div>
//             <div className="bm-pan-row">
//               {!pctHidden && (
//               <label>
//                 <small>Org %</small>
//                 <input
//                   className={"bm-pin bm-pin-big" + (orgPending ? " ed" : "")}
//                   type="number"
//                   min="0"
//                   max="100"
//                   step="0.1"
//                   placeholder="0.00"
//                   value={orgPct}
//                   disabled={!canEditPct || savingOrg}
//                   onFocus={selectOnFocus}
//                   onChange={(e) => setOrgPct(e.target.value)}
//                   aria-label="Organization budget percentage"
//                 />
//               </label>
//               )}
//               {!reasonHidden && (
//               <label className="bm-grow">
//                 <small>Reason</small>
//                 <input
//                   className="bm-txt"
//                   type="text"
//                   placeholder="Reason"
//                   value={orgReason}
//                   disabled={!canEditReason || savingOrg}
//                   onChange={(e) => setOrgReason(e.target.value)}
//                   aria-label="Reason for organization percentage"
//                 />
//               </label>
//               )}
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={
//                   !canEditPct || savingOrg || cycleLoading || !activeCycle
//                 }
//                 onClick={applyOrgPercentage}
//               >
//                 {savingOrg ? "Saving…" : "Apply org %"}
//               </button>
//             </div>
//           </div>

//           {!pctHidden && (
//           <div className="bm-pan">
//             <div className="bm-pan-head">
//               <b>Tech-ED Budget</b>
//               <span className="bm-mut">Same % for every Tech-ED</span>
//             </div>
//             <div className="bm-pan-row">
//               <label>
//                 <small>% for all</small>
//                 <input
//                   className="bm-pin bm-pin-big"
//                   type="number"
//                   min="0"
//                   max="100"
//                   step="0.1"
//                   placeholder="%"
//                   value={allPct}
//                   disabled={!canEditPct || !orgApplied || savingOrg}
//                   onFocus={selectOnFocus}
//                   onChange={(e) => applyPctToAll(e.target.value)}
//                   aria-label="Percentage for all Tech-EDs"
//                 />
//               </label>
//               <span className="bm-hint"></span>
//               <button
//                 type="button"
//                 className="bm-btn"
//                 disabled={!canEditPct || (!pendingCount && !stagedCount)}
//                 onClick={discard}
//               >
//                 Discard
//               </button>
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={!canEditPct || !orgApplied || !draftCount || savingOrg}
//                 onClick={() => apply()}
//               >
//                 Apply all
//               </button>
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={
//                   !canEditPct ||
//                   !orgApplied ||
//                   !stagedCount ||
//                   draftCount > 0 ||
//                   savingOrg
//                 }
//                 onClick={() => publishChanges()}
//               >
//                 {savingOrg ? "Publishing…" : "Publish all"}
//               </button>
//             </div>
//           </div>
//           )}
//         </div>

//         <div className="bm-tiles" aria-label="Organization budget summary">
//           <div className="bm-tile">
//             <small>Org budget base</small>
//             <b>{money(orgBase)}</b>
//           </div>
//           <div className="bm-tile">
//             <small>Original budget</small>
//             <b>{orgApplied ? money(originalOrgBudget) : "—"}</b>
//           </div>
//           {!updatedHidden && (
//           <div className="bm-tile bm-tile-hl">
//             <small>Updated budget</small>
//             <b>{orgApplied ? money(displayedOrgUpdated) : "—"}</b>
//             {orgApplied
//               ? deltaNode(originalOrgBudget, displayedOrgUpdated)
//               : null}
//             {orgApplied &&
//             orgPending &&
//             Math.round(previewOrgBudget) !== Math.round(displayedOrgUpdated) ? (
//               <em className="bm-mut">
//                 After pending: {money(previewOrgBudget)}
//               </em>
//             ) : null}
//           </div>
//           )}
//           <div className="bm-tile">
//             <small>Allotted to Tech-EDs</small>
//             <b>
//               {orgApplied && displayedOrgUpdated > 0
//                 ? pct2((appliedTotal / displayedOrgUpdated) * 100)
//                 : "—"}
//             </b>
//             {orgApplied ? (
//               <em className="bm-mut">
//                 {money(appliedTotal)} of {money(displayedOrgUpdated)}
//                 {Math.round(previewTotal) !== Math.round(appliedTotal) &&
//                 previewOrgBudget > 0
//                   ? " · After pending: " +
//                     pct2((previewTotal / previewOrgBudget) * 100)
//                   : ""}
//                 {availableAfterAllocation < -0.5
//                   ? " · over by " + money(-availableAfterAllocation)
//                   : ""}
//               </em>
//             ) : null}
//           </div>
//           <div className="bm-tile">
//             <small>Budget utilised</small>
//             <b>
//               {orgApplied && displayedOrgUpdated > 0
//                 ? pct2((displayedUtilized / displayedOrgUpdated) * 100)
//                 : "—"}
//             </b>
//             {orgApplied && displayedOrgUpdated > 0 ? (
//               <em className="bm-mut">
//                 {money(displayedUtilized)} of {money(displayedOrgUpdated)}
//               </em>
//             ) : null}
//           </div>
//           {!teamHidden && (
//           <div className="bm-tile">
//             <small>Team count</small>
//             <b>
//               {orgApplied ? (
//                 <>
//                   {orgOriginalCount} → {orgCurrentCount}
//                 </>
//               ) : (
//                 "—"
//               )}
//             </b>
//           </div>
//           )}
//         </div>

//         <span className="bm-chip">Tech-EDs</span>

//         <div className="bm-tw">
//           <FilterStatus tf={tf} noun="Tech-EDs" />
//           <table className="bm-table" style={resizableTableStyle(rz, hrKeys)}>
//             <ResizableCols rz={rz} keys={hrKeys} />
//             <thead>
//               <tr>
//                 {hrCols.map((c) => (
//                   <FilterTh
//                     key={c.key}
//                     tf={tf}
//                     rz={rz}
//                     col={c}
//                     className={c.num ? "bm-n" : ""}
//                     closeOnScroll
//                   />
//                 ))}
//                 {!reasonHidden && <FilterTh tf={tf} rz={rz} noFilter col={{ key: "reason", label: "Reason" }} />}
//                 <FilterTh tf={tf} rz={rz} noFilter col={{ key: "update", label: "Update" }} />
//                 <FilterTh tf={tf} rz={rz} noFilter col={{ key: "last", label: "Last Changed" }} />
//               </tr>
//             </thead>
//             <tbody>
//               {orgApplied && rows.length ? (
//                 visibleRows.map((r, rowIdx) => {
//                   const p = previewPct(r);
//                   const changing = Number(p) !== r.pct;
//                   const hasPending = Object.prototype.hasOwnProperty.call(
//                     pending,
//                     r.name,
//                   );
//                   const hasStaged =
//                     Object.prototype.hasOwnProperty.call(staged, r.name) &&
//                     Number(staged[r.name]) !== Number(r.pct);
//                   const open = !!history[r.name];
//                   const rowAudit = auditState.techEd.filter(
//                     (a) => a.owner === r.name,
//                   );
//                   const sourceOverride =
//                     overrides[r.name] ||
//                     (hasPending && Number(p) !== amount(orgPct));
//                   const tag = hasStaged
//                     ? r.pctSet
//                       ? "Change applied · not published (live " +
//                         Number(r.pct).toFixed(2) +
//                         ")"
//                       : "Applied · not published"
//                     : !r.pctSet
//                       ? "No % yet"
//                       : "";
//                   return (
//                     <FragmentRow key={r.name}>
//                       <tr
//                         className={
//                           "bm-data " +
//                           (rowIdx % 2 ? "bm-be" : "bm-bo") +
//                           (hasPending ? " bm-edrow" : "")
//                         }
//                       >
//                         <td className="bm-rl">
//                           {r.name}
//                           {tag ? (
//                             <>
//                               {" "}
//                               <span className="bm-tag">{tag}</span>
//                             </>
//                           ) : null}
//                         </td>
//                         <td className="bm-n">
//                           {money(r.base)}
//                         </td>
//                         {!pctHidden && (
//                         <td className="bm-in">
//                           <div className="bm-pin-cell">
//                             <input
//                               className={"bm-pin" + (hasPending ? " ed" : "")}
//                               type="number"
//                               min="0"
//                               max="100"
//                               step="0.1"
//                               placeholder="Enter %"
//                               value={p}
//                               disabled={!canEditPct}
//                               onFocus={selectOnFocus}
//                               title={
//                                 changing
//                                   ? Number(r.pct).toFixed(2) +
//                                     " → " +
//                                     Number(p).toFixed(2) +
//                                     " (not applied yet)"
//                                   : undefined
//                               }
//                               onChange={(e) =>
//                                 setRowPct(r.name, e.target.value)
//                               }
//                               aria-label={"Percentage for " + r.name}
//                             />
//                           </div>
//                           {sourceOverride ? (
//                             <div className="bm-source">
//                               <span className="bm-source-override">
//                                 Override
//                               </span>
//                               <button
//                                 type="button"
//                                 className="bm-text-action"
//                                 disabled={!canEditPct}
//                                 onClick={() => resetRow(r.name)}
//                               >
//                                 Reset to org %
//                               </button>
//                             </div>
//                           ) : null}
//                         </td>
//                         )}
//                         <td className="bm-n">
//                           {money(rowOriginal(r))}
//                         </td>
//                         {!updatedHidden && (
//                           <td className="bm-n bm-calc">
//                             {money(r.updated)}
//                           </td>
//                         )}
//                         {!teamHidden && (
//                           <>
//                             <td className="bm-n">
//                               {r.team0}
//                             </td>
//                             <td className="bm-n">
//                               {r.team}
//                             </td>
//                           </>
//                         )}
//                         {!reasonHidden && (
//                         <td>
//                           <input
//                             type="text"
//                             className="bm-txt bm-reason"
//                             placeholder="Reason (optional)"
//                             value={
//                               rowReasons[r.name] ?? stagedReasons[r.name] ?? ""
//                             }
//                             disabled={!canEditReason || (!hasPending && !hasStaged)}
//                             readOnly={!hasPending && hasStaged}
//                             onChange={(e) =>
//                               setRowReasons((x) => ({
//                                 ...x,
//                                 [r.name]: e.target.value,
//                               }))
//                             }
//                             aria-label={"Reason for " + r.name}
//                           />
//                         </td>
//                         )}
//                         <td className="bm-ract">
//                           <button
//                             type="button"
//                             className="bm-hbtn bm-hbtn-apply"
//                             disabled={!canEditPct || !hasPending || savingOrg}
//                             onClick={() => apply(r.name)}
//                           >
//                             Apply
//                           </button>{" "}
//                           <button
//                             type="button"
//                             className="bm-hbtn bm-hbtn-pub"
//                             disabled={
//                               !canEditPct ||
//                               !hasStaged ||
//                               hasPending ||
//                               savingOrg
//                             }
//                             onClick={() => publishChanges(r.name)}
//                           >
//                             Publish
//                           </button>
//                         </td>
//                         <td>
//                           {canAudit ? (
//                             <button
//                               type="button"
//                               className="bm-hbtn"
//                               aria-expanded={open}
//                               onClick={() =>
//                                 setHistory((x) => ({
//                                   ...x,
//                                   [r.name]: !x[r.name],
//                                 }))
//                               }
//                             >
//                               History {open ? "▴" : "▾"}
//                             </button>
//                           ) : (
//                             <span className="bm-mut">—</span>
//                           )}
//                         </td>
//                       </tr>
//                       {open && canAudit ? (
//                         <tr className="bm-sub">
//                           <td colSpan={visibleColCount}>
//                             <div className="bm-hist">
//                               <AuditTable rows={rowAudit} />
//                             </div>
//                           </td>
//                         </tr>
//                       ) : null}
//                     </FragmentRow>
//                   );
//                 })
//               ) : (
//                 <tr>
//                   <td colSpan={visibleColCount} className="bm-empty">
//                     {!orgApplied
//                       ? "Press Apply org % to load the Tech-ED list from the Appraisal Sheet."
//                       : budgetLoading
//                         ? "Loading Tech-ED budget rows…"
//                         : "No Tech-ED assignments were found for this appraisal cycle."}
//                   </td>
//                 </tr>
//               )}
//               {orgApplied && rows.length ? (
//                 <tr className="bm-tot">
//                   <td>Total</td>
//                   <td className="bm-n">{money(visibleTotal.base)}</td>
//                   {!pctHidden && <td></td>}
//                   <td className="bm-n">{money(visibleTotal.original)}</td>
//                   {!updatedHidden && <td className="bm-n">{money(visibleTotal.updated)}</td>}
//                   {!teamHidden && (
//                     <>
//                       <td className="bm-n">{visibleTotal.team0}</td>
//                       <td className="bm-n">{visibleTotal.team}</td>
//                     </>
//                   )}
//                   {!reasonHidden && <td></td>}
//                   <td></td>
//                   <td></td>
//                 </tr>
//               ) : null}
//             </tbody>
//           </table>
//         </div>

//         <div className="bm-foot">
//           {!orgApplied
//             ? "Apply org % first to load the Tech-ED list"
//             : stripMessage +
//               (stagedCount
//                 ? " · " + stagedCount + " applied, not published"
//                 : "") +
//               (notPublishedCount
//                 ? " · " +
//                   notPublishedCount +
//                   " Tech-ED" +
//                   (notPublishedCount > 1 ? "s" : "") +
//                   " not published"
//                 : "")}
//         </div>
//       </div>
//     </div>
//   );
// }

// /* tbody can hold several <tr> per item; a fragment keeps the table valid. */
// function FragmentRow({ children }) {
//   return <>{children}</>;
// }

// function HRAuditTrail() {
//   const {
//     techEdOwners = [],
//     employeeRows = [],
//     activeBudgetCycleId = "",
//     budgetAuditLog = [],
//   } = useBudget();
//   const [selectedCycleType] = useSelectedCycleType();
//   // The Tech-Ed filter must come from the budget roster. The old screen
//   // referenced an undefined local variable named "rows" and crashed on mount.
//   const rows = useMemo(() => {
//     const seen = new Set();
//     return techEdOwners
//       .map((item) => {
//         const value = ownerName(
//           item.assignment || item.name || item.employee_id || item.row_id,
//           employeeRows,
//         );
//         return { name: value };
//       })
//       .filter((item) => {
//         const key = normalizeOwnerKey(item.name);
//         if (!key || seen.has(key)) return false;
//         seen.add(key);
//         return true;
//       })
//       .sort((a, b) => a.name.localeCompare(b.name));
//   }, [techEdOwners, employeeRows]);
//   const [orgDates, setOrgDates] = useState({ from: "", to: "" });
//   const [tedDates, setTedDates] = useState({ from: "", to: "" });
//   const [filter, setFilter] = useState("all");
//   const [legacyAuditState, setLegacyAuditState] = useState(() => readBudgetAudit());
//   const exceptionalAuditState = useMemo(() => ({
//     org: budgetAuditLog
//       .filter((entry) => entry.level === "org")
//       .map((entry) => ({ ...entry, owner: "Org", from: entry.before, to: entry.after, before: null, after: null, cycleId: activeBudgetCycleId })),
//     techEd: budgetAuditLog
//       .filter((entry) => entry.level === "techEd")
//       .map((entry) => {
//         const owner = techEdOwners.find((item) =>
//           normalizeOwnerKey(item.employee_id || item.assignment || item.name) === normalizeOwnerKey(entry.name),
//         );
//         return {
//           ...entry,
//           owner: owner?.assignment || ownerName(entry.name, employeeRows),
//           from: entry.before,
//           to: entry.after,
//           before: null,
//           after: null,
//           cycleId: activeBudgetCycleId,
//         };
//       }),
//   }), [budgetAuditLog, activeBudgetCycleId, employeeRows, techEdOwners]);
//   const auditState = String(selectedCycleType || "").toLowerCase() === "exceptional"
//     ? exceptionalAuditState
//     : legacyAuditState;

//   useEffect(() => {
//     const refreshAudit = () => setLegacyAuditState(readBudgetAudit());
//     refreshAudit();
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
//       window.addEventListener("storage", refreshAudit);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:budget-audit-updated",
//           refreshAudit,
//         );
//         window.removeEventListener("storage", refreshAudit);
//       }
//     };
//   }, []);

//   // Local audit entries are retained for historical reference but the current
//   // screen only shows entries belonging to the Active appraisal cycle.
//   const orgRows = auditState.org.filter(
//     (r) =>
//       Boolean(activeBudgetCycleId) &&
//       String(r.cycleId || "") === String(activeBudgetCycleId) &&
//       (!orgDates.from || r.date >= orgDates.from) &&
//       (!orgDates.to || r.date <= orgDates.to),
//   );
//   const tedRows = auditState.techEd.filter(
//     (r) =>
//       Boolean(activeBudgetCycleId) &&
//       String(r.cycleId || "") === String(activeBudgetCycleId) &&
//       (!tedDates.from || r.date >= tedDates.from) &&
//       (!tedDates.to || r.date <= tedDates.to) &&
//       (filter === "all" || r.owner === filter),
//   );

//   return (
//     <div className="flex flex-col gap-2">
//       <div className="px-1 text-right text-[11px] text-slate-600">
//         Audit lines can't be edited or deleted
//       </div>
//       <section
//         className="overflow-hidden rounded-[10px] border bg-white"
//         style={{ borderColor: BORDER }}
//       >
//         <div
//           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
//           style={{ background: NAVY }}
//         >
//           {String(selectedCycleType || '').toLowerCase() === 'exceptional' ? 'Org Amount — Audit Trail' : 'Org % — Audit Trail'}
//         </div>
//         <div className="p-3.5">
//           <AuditTable
//             rows={orgRows}
//             dateFilter={orgDates}
//             onDateFilter={setOrgDates}
//             showOwner={false}
//             budgetLabel="Org Budget"
//             amountMode={String(selectedCycleType || "").toLowerCase() === "exceptional"}
//           />
//         </div>
//       </section>
//       <section
//         className="overflow-hidden rounded-[10px] border bg-white"
//         style={{ borderColor: BORDER }}
//       >
//         <div
//           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
//           style={{ background: NAVY }}
//         >
//           {String(selectedCycleType || '').toLowerCase() === 'exceptional' ? 'Tech-ED Amount — Audit Trail' : 'Tech-ED % — Audit Trail'}
//         </div>
//         <div className="flex items-center gap-2 border-b border-[#e1e5eb] px-3.5 py-2 text-[12px]">
//           <label>
//             Tech-ED
//             <select
//               value={filter}
//               onChange={(e) => setFilter(e.target.value)}
//               className="ml-2 h-7 rounded border border-[#cbd3df] px-2"
//             >
//               <option value="all">All</option>
//               {rows.map((r) => (
//                 <option key={r.name} value={r.name}>
//                   {r.name}
//                 </option>
//               ))}
//             </select>
//           </label>
//         </div>
//         <div className="p-3.5">
//           <AuditTable
//             rows={tedRows}
//             dateFilter={tedDates}
//             onDateFilter={setTedDates}
//             ownerLabel="Tech-ED"
//             amountMode={String(selectedCycleType || "").toLowerCase() === "exceptional"}
//           />
//         </div>
//       </section>
//     </div>
//   );
// }

// /* =====================================================================
//    PAGE SWITCH
//    ===================================================================== */

// function ExceptionalTechEdBudgetView() {
//   const user = useCatalystUser();
//   const { budgetDistributionRows = [], techEdOwners = [], activeBudgetCycleId = "", loading, error } = useBudget();
//   const owner = techEdOwnerForLogin(techEdOwners, user, (item) =>
//     [item?.employee_id, item?.row_id, item?.ROWID, item?.assignment, item?.name, item?.email, item?.email_id]
//       .filter(Boolean)
//       .some((value) => String(value).trim().toLowerCase() === String(user?.empId || user?.emp_id || user?.email || user?.name || "").trim().toLowerCase()),
//   );
//   const identities = [
//     user?.empId, user?.emp_id, user?.employee_id, user?.employeeId,
//     owner?.employee_id, owner?.row_id, owner?.ROWID, owner?.assignment, owner?.name,
//   ].map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
//   const row = budgetDistributionRows.find((item) => {
//     if (String(item.appraisal_cycle_id || "") !== String(activeBudgetCycleId)) return false;
//     const raw = String(item.appraiser_tech_ed_id || item.tech_ed_id || "").trim().toLowerCase();
//     return identities.some((identity) => raw === identity || raw.split(/\s+-\s+/).includes(identity));
//   }) || null;
//   const allocated = Number(row?.applied_budget ?? row?.calculated_budget) || 0;
//   const utilised = Number(row?.total_utilization ?? row?.budget_utilized) || 0;
//   const remaining = allocated - utilised;
//   const money = (value) => formatMoney(Number.isFinite(Number(value)) ? Number(value) : 0);
//   const label = String(owner?.assignment || owner?.name || user?.name || "My Exceptional Budget");
//   return (
//     <div className="w-full rounded-xl border border-[#D5DFEB] bg-white p-4 text-[#0f1f33] shadow-sm">
//       <h2 className="text-[17px] font-bold text-[#102A43]">My Exceptional Budget</h2>
//       <p className="mt-1 text-[12px] text-slate-500">{label}</p>
//       {error ? <p className="mt-3 text-[12px] text-red-600">{error}</p> : null}
//       <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
//         <div className="rounded-lg border border-[#D5DFEB] bg-[#F8FAFC] p-4">
//           <div className="text-[11px] font-semibold uppercase text-slate-500">Allocated Amount</div>
//           <div className="mt-2 text-[22px] font-bold text-[#102A43]">{money(allocated)}</div>
//         </div>
//         <div className="rounded-lg border border-[#D5DFEB] p-4">
//           <div className="text-[11px] font-semibold uppercase text-slate-500">Utilised</div>
//           <div className="mt-2 text-[22px] font-bold text-[#102A43]">{money(utilised)}</div>
//         </div>
//         <div className="rounded-lg border border-[#D5DFEB] p-4">
//           <div className="text-[11px] font-semibold uppercase text-slate-500">Remaining</div>
//           <div className={"mt-2 text-[22px] font-bold " + (remaining < 0 ? "text-red-600" : "text-emerald-700")}>{money(remaining)}</div>
//         </div>
//       </div>
//       <p className="mt-3 text-[11px] text-slate-500">{loading ? "Loading your Exceptional allocation…" : row ? "This view shows only your Tech-Ed allocation. Comp Manager distribution is not enabled for Exceptional cycles." : "No Exceptional Budget allocation has been assigned to your Tech-Ed account for the selected cycle."}</p>
//     </div>
//   );
// }

// function ExceptionalBudgetPage() {
//   const {
//     budgetMasterRows = [], budgetDistributionRows = [], techEdOwners = [],
//     activeBudgetCycleId = "", currentUser = {}, updateBudget, reload, loading,
//   } = useBudget();
//   const access = useAccess();
//   const roleKey = String(currentUser.role || access.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const isHr = ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(roleKey) || access.role === "locationHr";
//   const isLocationHr = access.role === "locationHr" || roleKey === "locationhr";
//   const canEdit = isHr && access.canScreen("budgetAllocation", "edit") &&
//     (isLocationHr || access.canAction("changeBudgetConfig"));
//   const master = budgetMasterRows.find((row) => String(row.appraisal_cycle_id || "") === String(activeBudgetCycleId)) || null;
//   const allocations = budgetDistributionRows.filter((row) => String(row.appraisal_cycle_id || "") === String(activeBudgetCycleId));
//   const [orgAmount, setOrgAmount] = useState("");
//   const [techEdChoice, setTechEdChoice] = useState("");
//   const [newAmount, setNewAmount] = useState("");
//   const [saving, setSaving] = useState(false);
//   const [error, setError] = useState("");
//   const [success, setSuccess] = useState("");
//   const [cycleName, setCycleName] = useState("");

//   useEffect(() => {
//     setOrgAmount(master?.org_budget_base !== undefined && master?.org_budget_base !== null
//       ? String(master.org_budget_base)
//       : master?.applied_budget !== undefined && master?.applied_budget !== null ? String(master.applied_budget) : "");
//   }, [master?.id, master?.org_budget_base, master?.applied_budget]);

//   useEffect(() => {
//     let mounted = true;
//     if (!activeBudgetCycleId) {
//       setCycleName("");
//       return () => { mounted = false; };
//     }
//     payrollCycleRequest("cycles").then((cycles) => {
//       if (!mounted) return;
//       const cycle = (Array.isArray(cycles) ? cycles : []).find((item) =>
//         String(item.id ?? item.appraisal_cycle_id ?? item.cycle_id ?? item.ROWID ?? "") === String(activeBudgetCycleId),
//       );
//       setCycleName(String(cycle?.name || cycle?.cycle_name || cycle?.appraisal_cycle_name || master?.appraisal_cycle_name || ""));
//     }).catch(() => { if (mounted) setCycleName(String(master?.appraisal_cycle_name || "")); });
//     return () => { mounted = false; };
//   }, [activeBudgetCycleId, master?.appraisal_cycle_name]);

//   const numberValue = (value) => {
//     const parsed = Number(String(value ?? "").replace(/[₹,\s]/g, ""));
//     return Number.isFinite(parsed) ? parsed : 0;
//   };
//   const money = (value) => formatMoney(numberValue(value));
//   const ownerValue = (owner) => String(owner?.employee_id || owner?.emp_id || owner?.assignment || owner?.name || owner?.row_id || "").trim();
//   const ownerLabel = (owner) => {
//     const raw = String(owner?.assignment || owner?.name || ownerValue(owner));
//     const id = String(owner?.employee_id || owner?.emp_id || "").trim();
//     const name = String(owner?.name || "").trim();
//     return id && name ? id + " - " + name : raw;
//   };
//   const ownerKey = (value) => String(value || "").trim().toLowerCase().split(/\s+-\s+/)[0];
//   const alreadyAdded = new Set(allocations.flatMap((row) =>
//     [
//       row.appraiser_tech_ed,
//       row.appraiser_tech_ed_id,
//       row.tech_ed_id,
//       row.tech_ed,
//     ].map(ownerKey).filter(Boolean),
//   ));
//   const availableOwners = techEdOwners.filter((owner) => {
//     const identities = [owner.employee_id, owner.row_id, owner.assignment]
//       .map(ownerKey).filter(Boolean);
//     return identities.length > 0 && !identities.some((identity) => alreadyAdded.has(identity));
//   });
//   const totalAllocated = allocations.reduce((sum, row) => sum + numberValue(row.applied_budget), 0);
//   const orgBudget = numberValue(orgAmount);
//   const savedOrgBudget = numberValue(master?.org_budget_base ?? master?.applied_budget);
//   const orgBudgetSaved = Boolean(master) && Math.abs(orgBudget - savedOrgBudget) < 0.5;
//   const orgRemaining = orgBudget - totalAllocated;

//   const saveOrgBudget = async () => {
//     const value = numberValue(orgAmount);
//     if (!activeBudgetCycleId) return setError("Select an Exceptional appraisal cycle first.");
//     if (!orgAmount.trim() || value <= 0) return setError("Enter a valid Org budget amount.");
//     if (value + 0.5 < totalAllocated) return setError("The Org budget cannot be lower than the amount already allocated to Tech-Eds.");
//     setSaving(true); setError(""); setSuccess("");
//     try {
//       await updateBudget(master?.id || "", {
//         appraisal_cycle_id: activeBudgetCycleId, budget_percentage: 0,
//         org_budget_base: value, calculated_budget: value, applied_budget: value,
//         budget_utilized: Number(master?.budget_utilized) || 0,
//       }, "master");
//       await reload();
//       setSuccess("Org budget amount saved.");
//     } catch (e) {
//       setError(e?.message || "Could not save the Org budget amount.");
//     } finally { setSaving(false); }
//   };

//   const addTechEd = async () => {
//     const owner = techEdOwners.find((item) => ownerValue(item) === techEdChoice);
//     const techEdId = ownerValue(owner).split(/\s+-\s+/)[0].trim();
//     const value = numberValue(newAmount);
//     if (!techEdId) return setError("Select a Tech-Ed.");
//     if (!orgBudgetSaved || savedOrgBudget <= 0) return setError("Save the Org Budget Base Amount before adding a Tech-Ed allocation.");
//     if (!newAmount.trim() || value <= 0) return setError("Enter a valid Tech-Ed allocation amount.");
//     if (value > orgRemaining + 0.5) return setError("The allocation exceeds the remaining Org budget.");
//     setSaving(true); setError(""); setSuccess("");
//     try {
//       await updateBudget("", {
//         appraisal_cycle_id: activeBudgetCycleId, appraiser_tech_ed_id: techEdId,
//         percentage: null, budget_base: value, calculated_budget: value,
//         applied_budget: value, total_utilization: 0,
//       }, "distribution");
//       await reload();
//       setTechEdChoice(""); setNewAmount("");
//       setSuccess("Tech-Ed allocation added.");
//     } catch (e) {
//       setError(e?.message || "Could not add the Tech-Ed allocation.");
//     } finally { setSaving(false); }
//   };

//   const updateAllocation = async (row, raw) => {
//     const value = numberValue(raw);
//     const otherAllocated = totalAllocated - numberValue(row.applied_budget);
//     if (!orgBudgetSaved) return setError("Save the Org Budget Base Amount before changing Tech-Ed allocations.");
//     if (!String(raw).trim() || value < 0) return setError("Enter a valid allocation amount.");
//     if (otherAllocated + value > savedOrgBudget + 0.5) return setError("The allocation exceeds the Org budget.");
//     setSaving(true); setError(""); setSuccess("");
//     try {
//       await updateBudget(row.id, { budget_base: value, calculated_budget: value, applied_budget: value }, "distribution");
//       await reload();
//       setSuccess("Tech-Ed allocation updated.");
//     } catch (e) {
//       setError(e?.message || "Could not update the Tech-Ed allocation.");
//     } finally { setSaving(false); }
//   };

//   return (
//     <div className="w-full rounded-xl border border-[#D5DFEB] bg-white p-4 text-[#0f1f33] shadow-sm">
//       <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
//         <div>
//           <h2 className="text-[17px] font-bold text-[#102A43]">Exceptional Budget</h2>
//           <p className="mt-1 text-[12px] text-slate-500">{cycleName || "Selected Exceptional cycle"} · {activeBudgetCycleId || "No cycle selected"}</p>
//         </div>
//         <span className="rounded-md bg-[#EEF3FA] px-3 py-1.5 text-[12px] font-semibold text-[#1e3a5f]">Org → Tech-Ed</span>
//       </div>
//       {error ? <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div> : null}
//       {success ? <div className="mb-3 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-[12px] text-green-700">{success}</div> : null}
//       <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
//         <div className="rounded-lg border border-[#D5DFEB] bg-[#F8FAFC] p-3">
//           <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Org Budget Base Amount</div>
//           {canEdit ? (
//             <div className="mt-2 flex gap-2">
//               <input aria-label="Org budget amount" type="number" min="0" value={orgAmount} onChange={(e) => setOrgAmount(e.target.value)} className="h-9 min-w-0 flex-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[13px]" placeholder="Enter amount" />
//               <button type="button" onClick={saveOrgBudget} disabled={saving || loading} className="h-9 rounded-md bg-[#102A43] px-3 text-[12px] font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
//             </div>
//           ) : <div className="mt-2 text-[20px] font-bold">{money(master?.org_budget_base ?? master?.applied_budget)}</div>}
//         </div>
//         <div className="rounded-lg border border-[#D5DFEB] p-3">
//           <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tech-Ed Allocated</div>
//           <div className="mt-2 text-[20px] font-bold">{money(totalAllocated)}</div>
//         </div>
//         <div className="rounded-lg border border-[#D5DFEB] p-3">
//           <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Org Remaining</div>
//           <div className={"mt-2 text-[20px] font-bold " + (orgRemaining < -0.5 ? "text-red-600" : "text-emerald-700")}>{money(orgRemaining)}</div>
//         </div>
//       </div>
//       {canEdit ? (
//         <div className="mb-4 rounded-lg border border-[#D5DFEB] p-3">
//           <div className="mb-2 text-[13px] font-bold text-[#102A43]">Add Tech-Ed Allocation</div>
//           <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(220px,1fr)_220px_auto]">
//             <select value={techEdChoice} onChange={(e) => setTechEdChoice(e.target.value)} className="h-9 rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px]">
//               <option value="">Select Tech-Ed</option>
//               {availableOwners.map((owner, index) => <option key={ownerValue(owner) || index} value={ownerValue(owner)}>{ownerLabel(owner)}</option>)}
//             </select>
//             <input type="number" min="0" value={newAmount} onChange={(e) => setNewAmount(e.target.value)} placeholder="Allocation amount" className="h-9 rounded-md border border-[#CBD5E1] px-2 text-[12px]" />
//             <button type="button" onClick={addTechEd} disabled={saving || !activeBudgetCycleId || !orgBudgetSaved || orgRemaining <= 0} className="h-9 rounded-md bg-[#2F6FED] px-4 text-[12px] font-semibold text-white disabled:opacity-50">Add Employee</button>
//           </div>
//         </div>
//       ) : null}
//       <div className="overflow-x-auto rounded-lg border border-[#D5DFEB]">
//         <table className="w-full min-w-[920px] border-collapse text-[12px]">
//           <thead className="bg-[#E6EEF8] text-[#1e3a5f]">
//             <tr>
//               <th className="border-b border-[#C9D8EC] px-3 py-2 text-left">Tech-Ed</th>
//               <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Allocated Amount</th>
//               <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Utilised</th>
//               <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Remaining</th>
//               <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Utilisation %</th>
//               {canEdit ? <th className="border-b border-[#C9D8EC] px-3 py-2 text-left">Action</th> : null}
//             </tr>
//           </thead>
//           <tbody>
//             {allocations.length ? allocations.map((row) => {
//               const allocated = numberValue(row.applied_budget);
//               const utilized = numberValue(row.total_utilization ?? row.budget_utilized);
//               const remaining = allocated - utilized;
//               const owner = techEdOwners.find((item) =>
//                 ownerValue(item).split(/\s+-\s+/)[0].trim().toLowerCase() === String(row.appraiser_tech_ed_id || "").toLowerCase(),
//               );
//               const label = owner ? ownerLabel(owner) : String(row.appraiser_tech_ed_id || "Tech-Ed");
//               return <tr key={row.id} className="odd:bg-white even:bg-[#F8FAFC]">
//                 <td className="border-b border-[#E5E7EB] px-3 py-2 font-semibold">{label}</td>
//                 <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">
//                   {canEdit ? <input type="number" min="0" defaultValue={allocated} key={row.id + ":" + allocated} onBlur={(e) => { if (numberValue(e.target.value) !== allocated) updateAllocation(row, e.target.value); }} className="h-8 w-36 rounded border border-[#CBD5E1] px-2 text-right" /> : money(allocated)}
//                 </td>
//                 <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">{money(utilized)}</td>
//                 <td className="border-b border-[#E5E7EB] px-3 py-2 text-right font-semibold">{money(remaining)}</td>
//                 <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">{allocated > 0 ? ((utilized / allocated) * 100).toFixed(2) + "%" : "0.00%"}</td>
//                 {canEdit ? <td className="border-b border-[#E5E7EB] px-3 py-2 text-slate-500">Edit amount</td> : null}
//               </tr>;
//             }) : <tr><td colSpan={canEdit ? 6 : 5} className="px-3 py-8 text-center text-slate-500">{loading ? "Loading Exceptional Budget…" : "No Tech-Ed allocations added for this cycle."}</td></tr>}
//           </tbody>
//         </table>
//       </div>
//       <p className="mt-3 text-[11px] text-slate-500">Exceptional allocations are fixed amounts. Comp Manager distribution is not included.</p>
//     </div>
//   );
// }

// export function BudgetMasterPage() {
//   const user = useCatalystUser();
//   const role = String(user?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
//   const access = useAccess();
//   const isHR = ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(role) || access.role === "locationHr";
//   const canAudit = access.canAction("viewAudit");
//   const [selectedCycleType] = useSelectedCycleType();
//   const [tab, setTab] = useState("budget");
//   const exceptional = String(selectedCycleType || "").toLowerCase() === "exceptional";
//   const tabClass = (active) =>
//     "h-11 border-b-2 px-1.5 text-[14px] transition-colors " +
//     (active
//       ? "border-[#102A43] font-extrabold text-[#102A43]"
//       : "border-transparent font-semibold text-[#4B5563] hover:text-[#102A43]");
//   useEffect(() => { setTab("budget"); }, [selectedCycleType]);
//   return (
//     <div className="w-full" style={{ fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif', fontVariantNumeric: "tabular-nums", color: "#0f1f33" }}>
//       {isHR ? (
//         <>
//           <div role="tablist" className="mb-2.5 flex items-center gap-5 border-b border-[#E5E7EB] bg-white px-5">
//             <button type="button" role="tab" aria-selected={tab === "budget"} onClick={() => setTab("budget")} className={tabClass(tab === "budget")}>
//               {exceptional ? "Exceptional Budget" : "Annual Budget"}
//             </button>
//             {canAudit && (
//               <button type="button" role="tab" aria-selected={tab === "audit"} onClick={() => setTab("audit")} className={tabClass(tab === "audit")}>
//                 Audit Trail
//               </button>
//             )}
//           </div>
//           {tab === "budget" || !canAudit
//             ? exceptional ? <ExceptionalBudgetPage /> : <HRApplyBudget />
//             : <HRAuditTrail />}
//         </>
//       ) : (
//         exceptional ? <ExceptionalTechEdBudgetView /> : <TechEdBudgetMasterPage />
//       )}
//     </div>
//   );
// }
// export { TechEdBudgetMasterPage };
// import { useEffect, useMemo, useRef, useState } from "react";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { useAccess } from "@/lib/access-store";
// import { useBudget, techEdOwnerForLogin } from "@/lib/budget-store";
// import { useAppraisal } from "@/lib/appraisal-store";
// import { TechEdBudgetMasterPage } from "./TechEdBudgetMasterPage";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";

// const NAVY = "#102A43";
// const TEAL = "#2F6FED";
// const BORDER = "#D5DFEB";
// const BUDGET_AUDIT_STORAGE_KEY = "excel-appraisal-budget-audit-v1";
const EMPTY_BUDGET_CYCLE_SNAPSHOT = Object.freeze({});

// function readBudgetAudit() {
//   if (typeof window === "undefined") return { org: [], techEd: [] };
//   try {
//     const parsed = JSON.parse(
//       window.localStorage.getItem(BUDGET_AUDIT_STORAGE_KEY) || "{}",
//     );
//     return {
//       org: Array.isArray(parsed.org) ? parsed.org : [],
//       techEd: Array.isArray(parsed.techEd) ? parsed.techEd : [],
//     };
//   } catch (_) {
//     return { org: [], techEd: [] };
//   }
// }

// function recordBudgetAudit(kind, entries) {
//   if (
//     typeof window === "undefined" ||
//     !Array.isArray(entries) ||
//     !entries.length
//   )
//     return;
//   try {
//     const current = readBudgetAudit();
//     const key = kind === "org" ? "org" : "techEd";
//     current[key] = [...entries, ...current[key]].slice(0, 2000);
//     window.localStorage.setItem(
//       BUDGET_AUDIT_STORAGE_KEY,
//       JSON.stringify(current),
//     );
//     window.dispatchEvent(new CustomEvent("appraisal:budget-audit-updated"));
//   } catch (error) {
//     // Audit-storage restrictions must not misreport a successfully saved budget as failed.
//     console.error("Could not persist local budget audit history:", error);
//   }
// }

// // "Original" budgets are captured the first time a budget is marked and kept
// // in this browser, so later % changes only move the Updated figures.
// const ORIGINAL_SNAPSHOT_KEY = "excel-appraisal-budget-original-v1";

// function readOriginalSnapshots() {
//   if (typeof window === "undefined") return {};
//   try {
//     const parsed = JSON.parse(
//       window.localStorage.getItem(ORIGINAL_SNAPSHOT_KEY) || "{}",
//     );
//     return parsed && typeof parsed === "object" ? parsed : {};
//   } catch (_) {
//     return {};
//   }
// }

// function writeOriginalSnapshots(value) {
//   if (typeof window === "undefined") return;
//   try {
//     window.localStorage.setItem(ORIGINAL_SNAPSHOT_KEY, JSON.stringify(value));
//   } catch (_) {
//     // Storage may be blocked; the screen still works from server values.
//   }
// }

// /* ---------- helpers ---------- */
// function normalizeOwnerKey(value) {
//   const text = String(value || "")
//     .trim()
//     .toLowerCase()
//     .replace(/\s+/g, " ");
//   // Only treat an ID-looking prefix as an ID. A plain name (including names
//   // containing hyphens) must remain a searchable owner value.
//   const pair = text.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   return pair ? pair[1] : text;
// }

// function canonicalOwnerKey(value, employees = []) {
//   const raw = String(value || "").trim();
//   if (!raw) return "";
//   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   const rawId = pair ? pair[1].trim() : "";
//   const rawName = pair ? pair[2].trim() : raw;
//   const valuesFor = (employee) =>
//     [
//       employee.row_id,
//       employee.ROWID,
//       employee.emp_id,
//       employee.employee_id,
//       employee.name,
//       employee.employee_name,
//       employee.emp_name,
//       employee.email,
//       employee.email_id,
//     ]
//       .filter(Boolean)
//       .map(normalizeOwnerKey);
//   const matched = employees.find((employee) => {
//     const values = valuesFor(employee);
//     return (
//       values.includes(normalizeOwnerKey(raw)) ||
//       (rawId && values.includes(normalizeOwnerKey(rawId))) ||
//       (rawName && values.includes(normalizeOwnerKey(rawName)))
//     );
//   });
//   if (matched) {
//     const id = String(matched.emp_id || matched.employee_id || "").trim();
//     const name = String(
//       matched.name || matched.employee_name || matched.emp_name || "",
//     ).trim();
//     return normalizeOwnerKey(id || name || raw);
//   }
//   return normalizeOwnerKey(rawId || raw);
// }

// function ownerName(value, employees = []) {
//   const raw = String(value || "").trim();
//   if (!raw) return "Unassigned";
//   const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
//   const rawId = pair ? pair[1].trim() : "";
//   const rawName = pair ? pair[2].trim() : raw;
//   const person = employees.find((employee) => {
//     const id = String(employee.emp_id || employee.employee_id || "").trim();
//     const name = String(
//       employee.name || employee.employee_name || employee.emp_name || "",
//     ).trim();
//     const email = String(employee.email || employee.email_id || "").trim();
//     return [id, name, email].some(
//       (candidate) =>
//         candidate &&
//         [
//           normalizeOwnerKey(raw),
//           normalizeOwnerKey(rawId),
//           normalizeOwnerKey(rawName),
//         ]
//           .filter(Boolean)
//           .includes(normalizeOwnerKey(candidate)),
//     );
//   });
//   if (person) {
//     const id = String(person.emp_id || person.employee_id || "").trim();
//     const name = String(
//       person.name || person.employee_name || person.emp_name || "",
//     ).trim();
//     return id && name ? id + " - " + name : name || id || raw;
//   }
//   return pair ? pair[2].trim() : raw;
// }

// function amount(value) {
//   if (typeof value === "number") return Number.isFinite(value) ? value : 0;
//   if (value === null || value === undefined || value === "") return 0;
//   const n = Number(
//     String(value)
//       .trim()
//       .replace(/[₹,\s]/g, "")
//       .replace(/^(?:INR|Rs\.?)/i, ""),
//   );
//   return Number.isFinite(n) ? n : 0;
// }

// // Amount with Indian grouping (no lakh rounding), e.g. 12,34,567.50
// const INR = new Intl.NumberFormat("en-IN", {
//   minimumFractionDigits: 0,
//   maximumFractionDigits: 0,
// });
// function money(value) {
//   return INR.format(amount(value));
// }

// // Select the whole value when a % field gets focus (click or Tab).
// function selectOnFocus(event) {
//   const input = event.currentTarget;
//   requestAnimationFrame(() => {
//     if (document.activeElement === input) input.select();
//   });
// }

// // Two-decimal percentage for the summary tiles.
// function pct2(value) {
//   return Number(value || 0).toFixed(2) + "%";
// }

// // Budget = base x % / 100 (same rule as the Tech ED screens and the budget engine).
// function bud(base, pct) {
//   return (amount(base) * amount(pct)) / 100;
// }

// // Original / Updated for one Tech ED row. Updated always follows base x %.
// // A stored "calculated" figure is the original snapshot; values saved under
// // the older base x (1 + %) rule are larger than the base, so they are ignored.
// function deriveRowBudgets(base, pct, pctSet, calculated) {
//   const updated = pctSet ? bud(base, pct) : 0;
//   const original = snapshotBudget(calculated, base) || updated;
//   return { original, updated };
// }

// // The "original" snapshot is the budget captured the first time a % was applied.
// // Snapshots saved under the older base x (1 + %) rule are above the base; taking
// // the base off gives the same figure under base x % / 100.
// function snapshotBudget(calculated, base) {
//   const value = amount(calculated);
//   const b = amount(base);
//   if (value <= 0) return 0;
//   return value > b + 0.5 ? Math.max(value - b, 0) : value;
// }

// function dateText(value) {
//   if (!value) return "—";
//   const p = String(value).split("-");
//   if (p.length !== 3) return value;
//   return (
//     p[2] +
//     "-" +
//     [
//       "Jan",
//       "Feb",
//       "Mar",
//       "Apr",
//       "May",
//       "Jun",
//       "Jul",
//       "Aug",
//       "Sep",
//       "Oct",
//       "Nov",
//       "Dec",
//     ][Number(p[1]) - 1]
//   );
// }

// function Panel({ title, count, open, onToggle, children }) {
//   return (
//     <section
//       className="overflow-hidden rounded-[10px] border bg-white shadow-[0_1px_2px_rgba(18,48,79,.06)]"
//       style={{ borderColor: BORDER }}
//     >
//       <button
//         type="button"
//         onClick={onToggle}
//         aria-expanded={open}
//         className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] font-semibold tracking-[.15px] text-white"
//         style={{ background: NAVY }}
//       >
//         <span>
//           {title}
//           {count ? (
//             <span className="ml-2 font-normal text-[#d6e4f5]">{count}</span>
//           ) : null}
//         </span>
//         <span className="text-[12px]">{open ? "▾" : "▸"}</span>
//       </button>
//       {open ? children : null}
//     </section>
//   );
// }

// /* Audit table: header alignment matches value alignment (numbers right, text left). */
// const AUDIT_COLS = [
//   ["Date", false],
//   ["Owner", false],
//   ["Old %", true],
//   ["New %", true],
//   ["Budget Before", true],
//   ["Budget After", true],
//   ["Changed By", false],
//   ["Reason", false],
// ];

// /* Date-range filter shown in the Date column header (replaces the old
//    From / To bar). Filtering is UI only: it narrows the rows already loaded. */
// function DateRangeFilter({ value, onChange }) {
//   const [open, setOpen] = useState(false);
//   const [draft, setDraft] = useState(value);
//   const [style, setStyle] = useState({});
//   const btnRef = useRef(null);
//   const panelRef = useRef(null);
//   const active = Boolean(value.from || value.to);

//   useEffect(() => {
//     if (!open) return undefined;
//     const onDown = (event) => {
//       if (
//         panelRef.current?.contains(event.target) ||
//         btnRef.current?.contains(event.target)
//       )
//         return;
//       setOpen(false);
//     };
//     const onKey = (event) => event.key === "Escape" && setOpen(false);
//     const close = () => setOpen(false);
//     document.addEventListener("mousedown", onDown, true);
//     document.addEventListener("keydown", onKey);
//     window.addEventListener("scroll", close, true);
//     window.addEventListener("resize", close);
//     return () => {
//       document.removeEventListener("mousedown", onDown, true);
//       document.removeEventListener("keydown", onKey);
//       window.removeEventListener("scroll", close, true);
//       window.removeEventListener("resize", close);
//     };
//   }, [open]);

//   const toggle = () => {
//     if (open) return setOpen(false);
//     const rect = btnRef.current.getBoundingClientRect();
//     const width = 230;
//     setStyle({
//       position: "fixed",
//       top: rect.bottom + 4,
//       left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
//       width,
//       zIndex: 999999,
//     });
//     setDraft(value);
//     setOpen(true);
//   };

//   const apply = () => {
//     let { from, to } = draft;
//     if (from && to && from > to) [from, to] = [to, from];
//     onChange({ from, to });
//     setOpen(false);
//   };
//   const clear = () => {
//     onChange({ from: "", to: "" });
//     setDraft({ from: "", to: "" });
//     setOpen(false);
//   };
//   const input =
//     "mt-1 h-8 w-full rounded border border-[#cbd3df] px-2 text-[12px] font-normal text-[#0f1f33]";

//   return (
//     <span className="relative inline-flex align-middle">
//       <button
//         ref={btnRef}
//         type="button"
//         onClick={toggle}
//         title="Filter Date"
//         aria-label="Filter Date"
//         aria-expanded={open}
//         className={
//           "ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded " +
//           (active
//             ? "bg-[#102A43] text-white"
//             : "text-[#64748b] hover:bg-[#e8edf3]")
//         }
//       >
//         <svg
//           width="12"
//           height="12"
//           viewBox="0 0 24 24"
//           fill="none"
//           stroke="currentColor"
//           strokeWidth="2.2"
//           strokeLinecap="round"
//           strokeLinejoin="round"
//           aria-hidden="true"
//         >
//           <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
//         </svg>
//       </button>
//       {open && (
//         <div
//           ref={panelRef}
//           style={style}
//           className="rounded-lg border border-[#d7dce3] bg-white p-3 text-left text-[12px] font-semibold text-[#334155] shadow-xl"
//         >
//           <label className="block">
//             From
//             <input
//               type="date"
//               value={draft.from}
//               onChange={(e) => setDraft({ ...draft, from: e.target.value })}
//               className={input}
//             />
//           </label>
//           <label className="mt-2 block">
//             To
//             <input
//               type="date"
//               value={draft.to}
//               onChange={(e) => setDraft({ ...draft, to: e.target.value })}
//               className={input}
//             />
//           </label>
//           <div className="mt-3 flex gap-2">
//             <button
//               type="button"
//               onClick={apply}
//               className="h-7 flex-1 rounded bg-[#102A43] text-[12px] font-semibold text-white"
//             >
//               Apply
//             </button>
//             <button
//               type="button"
//               onClick={clear}
//               className="h-7 flex-1 rounded border border-[#cbd3df] text-[12px] font-semibold text-[#334155] hover:bg-[#f1f5f9]"
//             >
//               Clear
//             </button>
//           </div>
//         </div>
//       )}
//     </span>
//   );
// }

// function AuditTable({
//   dateFilter,
//   onDateFilter,
//   rows,
//   showOwner = true,
//   ownerLabel = "Owner",
//   budgetLabel = "Budget",
// }) {
//   const cols = AUDIT_COLS.filter(([h]) => showOwner || h !== "Owner").map(
//     ([h, r]) => [
//       h === "Owner"
//         ? ownerLabel
//         : h === "Budget Before"
//           ? budgetLabel + " Before"
//           : h === "Budget After"
//             ? budgetLabel + " After"
//             : h,
//       r,
//     ],
//   );
//   const td = "border-b border-[#edf0f4] px-4 py-2 align-middle ";
//   return (
//     <div className="w-full overflow-x-auto">
//       <table className="w-full min-w-[980px] table-fixed border-collapse text-[12px] tabular-nums">
//         <colgroup>
//           {cols.map(([h]) => (
//             <col key={h} />
//           ))}
//         </colgroup>
//         <thead>
//           <tr>
//             {cols.map(([h, right]) => (
//               <th
//                 key={h}
//                 className={
//                   "border-b border-[#d7dce3] px-4 py-2 text-[11px] font-bold text-[#1e3a5f] " +
//                   (right ? "text-right" : "text-left")
//                 }
//               >
//                 {h}
//                 {h === "Date" && onDateFilter ? (
//                   <DateRangeFilter value={dateFilter} onChange={onDateFilter} />
//                 ) : null}
//               </th>
//             ))}
//           </tr>
//         </thead>
//         <tbody>
//           {rows.length ? (
//             rows.map((r, i) => (
//               <tr key={i}>
//                 <td className={td + "whitespace-nowrap"}>
//                   {dateText(r.date)}
//                   {r.time ? " " + r.time : ""}
//                 </td>
//                 {showOwner ? (
//                   <td className={td + "font-bold"}>{r.owner}</td>
//                 ) : null}
//                 <td className={td + "text-right"}>
//                   {r.from == null ? "—" : pct2(r.from)}
//                 </td>
//                 <td className={td + "text-right font-bold"}>{pct2(r.to)}</td>
//                 <td className={td + "text-right"}>
//                   {r.before == null ? "—" : money(r.before)}
//                 </td>
//                 <td className={td + "text-right"}>{money(r.after)}</td>
//                 <td className={td}>{r.by}</td>
//                 <td className={td}>{r.reason || "—"}</td>
//               </tr>
//             ))
//           ) : (
//             <tr>
//               <td colSpan={cols.length} className="px-3 py-4 text-slate-500">
//                 No changes in this date range.
//               </td>
//             </tr>
//           )}
//         </tbody>
//       </table>
//     </div>
//   );
// }

// /* =====================================================================
//    HR LOGIN
//    ===================================================================== */
// // [label, right-aligned, has column menu]
// const HR_COLS = [
//   ["Tech-ED", false, true],
//   ["Budget Base", true, true],
//   ["% Applied", false, true],
//   ["Budget", true, true],
//   ["Original", true, true],
//   ["Updated", true, true],
//   ["Original Count", true, true],
//   ["Current Count", true, true],
//   ["Reason", false, false],
//   ["Update", false, false],
//   ["Last Changed", false, false],
// ];

// const BUDGET_MASTER_CSS = `
// .bm-root{--ink:#111827;--muted:#6B7280;--navy:#102A43;--link:#1559A6;--line:#E5E7EB;--th-bg:#E6EEF8;--th-line:#C9D8EC;--row-odd:#FBFCFE;--row-even:#F2F5F9;--row-hover:#EAF2FF;--rl-bg:#EEF3FA;--info-bg:#DCEBFF;--info-border:#B9D3F5;--info:#1D4FA8;--main:#2F6FED;--edited:#FFE066;--edited-border:#C9A400;--err:#C0392B;--ok:#15803D;width:100%;padding:12px;background:#D5DFEB;border-radius:14px;color:var(--ink);font-family:"Inter","Segoe UI",Arial,sans-serif;font-size:12.5px;font-variant-numeric:tabular-nums}
// .bm-root *{box-sizing:border-box}
// .bm-root :where(button,input,select){font:inherit;color:inherit}
// .bm-root button:focus-visible,.bm-root input:focus-visible{outline:2px solid #2F6FED;outline-offset:2px}
// .bm-root input[type=number]{-moz-appearance:textfield;appearance:textfield}
// .bm-root input[type=number]::-webkit-outer-spin-button,.bm-root input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
// .bm-sheet{display:flex;flex-direction:column;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px 0;overflow:hidden}
// .bm-mut{color:var(--muted)}.bm-dn{color:var(--err)}.bm-up{color:var(--ok)}

// .bm-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border:1px solid;border-radius:8px;padding:9px 12px;line-height:1.45;font-weight:600}
// .bm-alert-warning{border-color:#f2d27a;background:#fff8e1;color:#7a4b00}
// .bm-alert-error{border-color:#e7b5ad;background:#fff5f3;color:#7c2d12}
// .bm-alert button{border:0;background:none;font-weight:700;cursor:pointer}

// .bm-pans{display:grid;grid-template-columns:1fr 1fr;gap:12px}
// .bm-pan{min-width:0;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
// .bm-pan-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px;font-size:12.5px}
// .bm-pan-head b{color:var(--navy);font-size:13px}
// .bm-pan-row{display:flex;align-items:flex-end;gap:10px}
// .bm-pan-row label{display:block}
// .bm-pan-row label.bm-grow{flex:1;min-width:0}
// .bm-pan-row small{display:block;margin-bottom:3px;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// .bm-hint{flex:1 1 auto;min-width:0;padding-bottom:9px;color:var(--muted);font-size:11.5px}

// .bm-pin{width:84px;border:1px solid #9CA3AF;border-radius:5px;padding:5px 8px;background:#fff;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
// .bm-pin:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// .bm-pin-big{height:34px;width:84px;font-size:16px;font-weight:800;color:var(--navy)}
// .bm-pin::placeholder{color:#9CA3AF;font-weight:600}
// .bm-pin.ed{background:var(--edited);border-color:var(--edited-border)}
// .bm-txt{width:100%;min-width:0;height:34px;border:1px solid #D1D5DB;border-radius:6px;padding:6px 10px;background:#fff}
// .bm-txt:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
// .bm-txt::placeholder{color:#9CA3AF}

// .bm-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border:1px solid #D1D5DB;background:#fff;border-radius:6px;padding:6px 12px;font-weight:700;white-space:nowrap;cursor:pointer}
// .bm-btn:hover:not(:disabled){background:#F9FAFB}
// .bm-btn:disabled{opacity:.45;cursor:not-allowed}
// .bm-btn-main{background:var(--main);border-color:var(--main);color:#fff;font-weight:800;text-transform:capitalize;letter-spacing:.03em}
// .bm-btn-main:hover:not(:disabled){background:#2560d4}

// .bm-tiles{display:flex;gap:8px;flex-wrap:wrap}
// .bm-tile{flex:1;min-width:110px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;background:#fff}
// .bm-tile small{display:block;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
// .bm-tile b{display:block;margin-top:2px;color:var(--navy);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
// .bm-tile em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;font-weight:700}
// .bm-tile-hl{background:var(--info-bg);border-color:var(--info-border)}

// .bm-chip{align-self:flex-start;display:inline-block;background:var(--th-bg);color:var(--navy);border:1px solid var(--th-line);border-radius:5px;padding:3px 9px;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:capitalize}

// .bm-tw{border:1px solid var(--th-line);border-radius:8px;overflow:auto;max-height:68vh}
// .bm-table{width:100%;border-collapse:collapse}
// .bm-table th{position:sticky;top:0;z-index:4;background:var(--th-bg);color:var(--navy);font-size:10.5px;font-weight:700;text-align:left;padding:9px 11px;border-bottom:1px solid var(--th-line);vertical-align:top;line-height:1.25;white-space:normal}
// .bm-table td{padding:8px 11px;border-bottom:1px solid #F0F1F3;white-space:nowrap;vertical-align:top;font-variant-numeric:tabular-nums}
// .bm-table .bm-n{text-align:right}
// .bm-table tbody tr.bm-bo td{background:var(--row-odd)}
// .bm-table tbody tr.bm-be td{background:var(--row-even)}
// /* frozen first column, sticky header and Total row */
// .bm-table th:first-child,.bm-table td:first-child{min-width:150px}
// .bm-table th:first-child{left:0;z-index:6}
// .bm-table tbody tr:not(.bm-sub):not(.bm-tot) td:first-child{position:sticky;left:0;z-index:2;box-shadow:inset -1px 0 0 var(--th-line)}
// .bm-table tr.bm-tot td{position:sticky;bottom:0;z-index:3}
// .bm-table tr.bm-tot td:first-child{left:0;z-index:5}
// .bm-dd{display:inline-block;margin-left:4px;border:1px solid var(--th-line);background:#fff;border-radius:4px;font-size:9px;line-height:14px;min-width:16px;height:16px;padding:0;text-align:center;color:var(--navy);cursor:pointer;vertical-align:middle}
// .bm-table th.bm-filt .bm-dd::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#FFE066;border:1px solid #C9A400;margin-right:2px;vertical-align:middle}
// .bm-gmenu{position:fixed;z-index:60;width:240px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(16,42,67,.18);padding:8px;font-size:11.5px;font-weight:600;max-height:70vh;overflow:auto}
// .bm-gmenu .bm-gi{display:block;width:100%;text-align:left;background:none;border:0;padding:5px 6px;border-radius:5px;cursor:pointer;font-weight:600}
// .bm-gmenu .bm-gi:hover{background:var(--row-hover)}
// .bm-gmenu .bm-gi-check{display:flex;gap:6px;align-items:center}
// .bm-gmenu hr{border:0;border-top:1px solid var(--line);margin:6px 0}
// .bm-gmenu .bm-gl{color:var(--muted);font-size:10.5px;font-weight:800;text-transform:capitalize;letter-spacing:.05em;margin:2px 0 4px}
// .bm-gmenu select,.bm-gmenu input[type=text]{width:100%;border:1px solid #D1D5DB;border-radius:5px;padding:4px 6px;font-size:11.5px;margin-bottom:4px;background:#fff}
// .bm-gmenu .bm-gck{max-height:150px;overflow:auto;margin-top:2px}
// .bm-gmenu .bm-gck label{display:flex;gap:6px;align-items:center;padding:2px 4px}
// .bm-gmenu .bm-gb{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
// .bm-btn-pri{background:var(--navy);border-color:var(--navy);color:#fff}
// .bm-btn-pri:hover:not(:disabled){background:#17385a}
// .bm-table tbody tr.bm-data:hover td{background:var(--row-hover)}
// .bm-table td.bm-rl{background:var(--rl-bg)!important;color:var(--navy);font-weight:700;border-right:1px solid var(--th-line)}
// .bm-table td.bm-in{background:#FFF9DC!important}
// .bm-table tr.bm-edrow td.bm-rl{box-shadow:inset 4px 0 0 var(--edited-border)}
// .bm-table tr.bm-sub>td{background:#fff!important;padding:0}
// .bm-table tr.bm-tot td{background:var(--th-bg)!important;color:var(--navy);font-weight:800;border-top:1px solid var(--th-line)}
// .bm-table td.bm-calc{font-weight:800;color:var(--info)}
// .bm-tag{color:var(--muted);font-weight:500}
// .bm-empty{padding:16px!important;color:var(--muted);text-align:left}
// .bm-pin-cell{display:flex;align-items:center}
// .bm-table .bm-pin{width:84px}
// .bm-table .bm-pin.bad{border-color:var(--err);outline:1px solid var(--err)}
// .bm-reason{width:150px;height:28px;font-size:12px}
// .bm-ract{white-space:nowrap}
// .bm-hbtn{border:1px solid #D1D5DB;border-radius:12px;padding:2px 9px;font-size:11px;color:#4B5563;background:#fff;cursor:pointer}
// .bm-hbtn:disabled{opacity:.4;cursor:default}
// .bm-hbtn-apply:not(:disabled){background:var(--main);color:#fff;border-color:var(--main);font-weight:700}
// .bm-hbtn-apply:hover:not(:disabled){background:#2560d4}
// .bm-hbtn-pub:not(:disabled){background:var(--navy);color:#fff;border-color:var(--navy)}
// .bm-source{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
// .bm-source-override{display:inline-flex;align-items:center;border-radius:5px;padding:2px 8px;font-size:11px;font-weight:700;background:#FEF6E7;color:#B7791F}
// .bm-text-action{border:0;background:none;color:var(--link);font-size:11px;font-weight:600;cursor:pointer;padding:0 0 0 2px}
// .bm-hist{padding:10px 14px;background:#fff}
// .bm-root .bm-hist .w-full{min-width:900px}

// .bm-foot{margin:0 -16px;padding:12px 16px;border-top:1px solid var(--info-border);background:var(--info-bg);color:var(--info);font-weight:700}

// @media(max-width:1050px){.bm-pans{grid-template-columns:1fr}}
// @media(max-width:760px){.bm-root{padding:8px}.bm-sheet{padding:12px 12px 0}.bm-foot{margin:0 -12px}.bm-pan-row{flex-wrap:wrap}}
// `;

// function deltaNode(from, to) {
//   const d = to - from;
//   if (Math.round(d) === 0) return <em className="bm-mut">no change</em>;
//   const down = d < 0;
//   return (
//     <em className={down ? "bm-dn" : "bm-up"}>
//       {down ? "▼" : "▲"} {money(Math.abs(d))} (
//       {((Math.abs(d) / (from || 1)) * 100).toFixed(2)}%)
//     </em>
//   );
// }

// /* ---------- Excel-style column menu (sort, wrap, condition, value list) ---------- */
// const MENU_OPS = [
//   ["contains", "contains"],
//   ["equals", "equals"],
//   ["not", "does not equal"],
//   ["gt", "is greater than"],
//   ["lt", "is less than"],
// ];

// function cellNumber(value) {
//   const t = String(value).replace(/[,\s%]/g, "");
//   return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
// }

// function compareCells(x, y) {
//   const nx = cellNumber(x);
//   const ny = cellNumber(y);
//   return !Number.isNaN(nx) && !Number.isNaN(ny)
//     ? nx - ny
//     : String(x).localeCompare(String(y));
// }

// function passesColumnFilter(filter, value) {
//   if (filter.vals && !filter.vals.includes(value)) return false;
//   if (filter.op && filter.val !== "") {
//     const a = cellNumber(value);
//     const b = cellNumber(filter.val);
//     const L = value.toLowerCase();
//     const R = filter.val.toLowerCase();
//     if (filter.op === "contains" && !L.includes(R)) return false;
//     if (filter.op === "equals" && L !== R && a !== b) return false;
//     if (filter.op === "not" && (L === R || a === b)) return false;
//     if (filter.op === "gt" && !(a > b)) return false;
//     if (filter.op === "lt" && !(a < b)) return false;
//   }
//   return true;
// }

// function ColumnMenu({
//   rect,
//   values,
//   filter,
//   wrap,
//   onSort,
//   onWrap,
//   onApply,
//   onClear,
// }) {
//   const [op, setOp] = useState(filter?.op || "");
//   const [val, setVal] = useState(filter?.val || "");
//   const [search, setSearch] = useState("");
//   const [checked, setChecked] = useState(() => new Set(filter?.vals || values));
//   const shown = values.filter((v) =>
//     v.toLowerCase().includes(search.toLowerCase()),
//   );
//   const allOn = shown.length > 0 && shown.every((v) => checked.has(v));
//   const left = Math.max(8, Math.min(rect.left, window.innerWidth - 256));
//   const top = Math.min(rect.bottom + 4, window.innerHeight - 120);

//   function toggleAll(on) {
//     setChecked((prev) => {
//       const next = new Set(prev);
//       shown.forEach((v) => (on ? next.add(v) : next.delete(v)));
//       return next;
//     });
//   }

//   function apply() {
//     const on = values.filter((v) => checked.has(v));
//     const next = {};
//     if (on.length < values.length) next.vals = on;
//     if (op && val.trim() !== "") {
//       next.op = op;
//       next.val = val.trim();
//     }
//     onApply(next.vals || next.op ? next : null);
//   }

//   return (
//     <div className="bm-gmenu" data-bm-menu style={{ left, top }}>
//       <button className="bm-gi" type="button" onClick={() => onSort(1)}>
//         Sort ↑
//       </button>
//       <button className="bm-gi" type="button" onClick={() => onSort(-1)}>
//         Sort ↓
//       </button>
//       <label className="bm-gi bm-gi-check">
//         <input
//           type="checkbox"
//           checked={wrap}
//           onChange={(e) => onWrap(e.target.checked)}
//         />{" "}
//         Wrap text in this column
//       </label>
//       <hr />
//       <div className="bm-gl">Condition</div>
//       <select value={op} onChange={(e) => setOp(e.target.value)}>
//         <option value="">No condition</option>
//         {MENU_OPS.map(([v, label]) => (
//           <option key={v} value={v}>
//             {label}
//           </option>
//         ))}
//       </select>
//       <input
//         type="text"
//         placeholder="Value"
//         value={val}
//         onChange={(e) => setVal(e.target.value)}
//       />
//       <hr />
//       <input
//         type="text"
//         placeholder="Search"
//         value={search}
//         onChange={(e) => setSearch(e.target.value)}
//       />
//       <div className="bm-gck">
//         <label>
//           <input
//             type="checkbox"
//             checked={allOn}
//             onChange={(e) => toggleAll(e.target.checked)}
//           />{" "}
//           Select all
//         </label>
//         {shown.map((v) => (
//           <label key={v}>
//             <input
//               type="checkbox"
//               checked={checked.has(v)}
//               onChange={(e) =>
//                 setChecked((prev) => {
//                   const next = new Set(prev);
//                   if (e.target.checked) next.add(v);
//                   else next.delete(v);
//                   return next;
//                 })
//               }
//             />{" "}
//             {v === "" ? "(blank)" : v}
//           </label>
//         ))}
//       </div>
//       <div className="bm-gb">
//         <button className="bm-btn" type="button" onClick={onClear}>
//           Clear
//         </button>
//         <button className="bm-btn bm-btn-pri" type="button" onClick={apply}>
//           Apply
//         </button>
//       </div>
//     </div>
//   );
// }

// function HRApplyBudget() {
//   const {
//     budgetMasterRows = [],
//     budgetDistributionRows = [],
//     employeeRows = [],
//     techEdOwners = [],
//     currentUser = {},
//     updateBudget,
//     reload: reloadBudget,
//     loading: budgetLoading,
//     error: budgetError = "",
//     budgetWarning = "",
//   } = useBudget();
//   // Dashboard is the source of truth for live Active + Eligible appraisal rows.
//   const { rows: dashboardRows = [], readOnlyCycle } = useAppraisal();
//   // Access rules (permissive when accessapi is unavailable).
//   const access = useAccess();
//   const canConfig =
//     access.canScreen("budgetAllocation", "edit") &&
//     access.canAction("changeBudgetConfig");
//   const canAudit = access.canAction("viewAudit");
//   const [rows, setRows] = useState([]);
//   const [orgPct, setOrgPct] = useState("");
//   const [pending, setPending] = useState({});
//   const [staged, setStaged] = useState({});
//   const [stagedReasons, setStagedReasons] = useState({});
//   // UI-only state: org-level reason, per-row reasons and the "% for all" field.
//   const [orgReason, setOrgReason] = useState("");
//   const [rowReasons, setRowReasons] = useState({});
//   const [allPct, setAllPct] = useState("");
//   const [error, setError] = useState("");
//   const [savingOrg, setSavingOrg] = useState(false);
//   const [origSnap, setOrigSnap] = useState(() => readOriginalSnapshots());
//   // Column menu state: filters / sort / wrap per column index.
//   const [gridFilters, setGridFilters] = useState({});
//   const [gridSort, setGridSort] = useState(null);
//   const [gridWrap, setGridWrap] = useState({});
//   const [colMenu, setColMenu] = useState(null);
//   useEffect(() => {
//     if (!colMenu) return undefined;
//     const close = (event) => {
//       if (
//         event.target.closest?.("[data-bm-menu]") ||
//         event.target.closest?.(".bm-dd")
//       )
//         return;
//       setColMenu(null);
//     };
//     document.addEventListener("mousedown", close);
//     return () => document.removeEventListener("mousedown", close);
//   }, [colMenu]);
//   const [history, setHistory] = useState({});
//   const [auditState, setAuditState] = useState(() => readBudgetAudit());
//   useEffect(() => {
//     const refreshAudit = () => setAuditState(readBudgetAudit());
//     refreshAudit();
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
//       window.addEventListener("storage", refreshAudit);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:budget-audit-updated",
//           refreshAudit,
//         );
//         window.removeEventListener("storage", refreshAudit);
//       }
//     };
//   }, []);
//   const [overrides, setOverrides] = useState({});
//   const [activeCycle, setActiveCycle] = useState(null);
//   const [cycleLoading, setCycleLoading] = useState(true);
//   const appraisalCycles = useMemo(
//     () =>
//       budgetMasterRows
//         .map((row) => ({
//           id: String(row.appraisal_cycle_id || ""),
//           label: String(
//             row.appraisal_cycle_name ||
//               row.appraisal_cycle_id ||
//               "Unknown cycle",
//           ),
//         }))
//         .filter((cycle) => cycle.id),
//     [budgetMasterRows],
//   );
//   const [selectedCycle, setSelectedCycle] = useState("");
//   const selectedMaster =
//     budgetMasterRows.find(
//       (row) => String(row.appraisal_cycle_id) === String(selectedCycle),
//     ) || null;

//   // Re-read the backend whenever Budget Master is opened, not only when the app provider first mounts.
//   useEffect(() => {
//     reloadBudget();
//   }, [reloadBudget]);

//   useEffect(() => {
//     let mounted = true;
//     payrollCycleRequest("cycles")
//       .then((cycles) => {
//         if (!mounted) return;
//         const active = (Array.isArray(cycles) ? cycles : []).find((cycle) => {
//           const status = String(cycle.status ?? cycle.cycle_status ?? "")
//             .trim()
//             .toLowerCase();
//           const archived = [true, 1, "true", "1", "yes"].includes(
//             typeof cycle.archived === "string"
//               ? cycle.archived.trim().toLowerCase()
//               : cycle.archived,
//           );
//           return status === "active" && !archived && !cycle.hidden;
//         });
//         setActiveCycle(active || null);
//       })
//       .catch((cycleError) => {
//         console.error("Failed to load active appraisal cycle:", cycleError);
//         if (mounted) setActiveCycle(null);
//       })
//       .finally(() => {
//         if (mounted) setCycleLoading(false);
//       });
//     return () => {
//       mounted = false;
//     };
//   }, []);

//   useEffect(() => {
//     const refreshActiveCycle = () => {
//       setActiveCycle(null);
//       setSelectedCycle("");
//       setCycleLoading(true);
//       payrollCycleRequest("cycles")
//         .then((cycles) => {
//           const active = (Array.isArray(cycles) ? cycles : []).find((cycle) => {
//             const status = String(cycle.status ?? cycle.cycle_status ?? "")
//               .trim()
//               .toLowerCase();
//             const archived = [true, 1, "true", "1", "yes"].includes(
//               typeof cycle.archived === "string"
//                 ? cycle.archived.trim().toLowerCase()
//                 : cycle.archived,
//             );
//             return status === "active" && !archived && !cycle.hidden;
//           });
//           setActiveCycle(active || null);
//         })
//         .catch(() => setActiveCycle(null))
//         .finally(() => setCycleLoading(false));
//     };
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:cycle-updated", refreshActiveCycle);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:cycle-updated",
//           refreshActiveCycle,
//         );
//       }
//     };
//   }, []);
//   useEffect(() => {
//     if (cycleLoading) return;
//     setSelectedCycle(activeCycle?.id ? String(activeCycle.id) : "");
//   }, [activeCycle, cycleLoading]);

//   useEffect(() => {
//     const employeeCounts = new Map();
//     const employeeBases = new Map();
//     const countedEligibleEmployees = new Set();
//     const ownerValues = new Map();
//     const techOwnerByAlias = new Map();
//     // Canonical Tech-Ed identity always comes from the Appraisal_Sheet-derived
//     // roster returned by the API. Map the Employee_Master ROWID, employee ID,
//     // display label and name to one stable employee-ID key.
//     (Array.isArray(techEdOwners) ? techEdOwners : []).forEach((item) => {
//       const label = String(item?.assignment || "").trim();
//       const id = String(item?.employee_id || "").trim();
//       const rowId = String(item?.row_id || item?.ROWID || "").trim();
//       const key = normalizeOwnerKey(id || label);
//       if (!key) return;
//       // Resolve an ID-only Tech-Ed entry back to Employee_Master for display.
//       const displayName =
//         String(item?.name || "").trim() ||
//         ownerName(label || id || rowId, employeeRows);
//       ownerValues.set(key, displayName || label || id || rowId);
//       [id, label, rowId, item?.name, displayName]
//         .filter(Boolean)
//         .forEach((alias) => {
//           techOwnerByAlias.set(normalizeOwnerKey(alias), key);
//         });
//     });
//     const resolveTechOwnerKey = (raw) => {
//       const text = String(raw || "").trim();
//       if (!text) return "";
//       const pair = text.match(/^([a-z]*\\d+)\\s*-\\s*(.+)$/i);
//       const candidates = [text, pair?.[1], pair?.[2]].filter(Boolean);
//       for (const candidate of candidates) {
//         const resolved = techOwnerByAlias.get(normalizeOwnerKey(candidate));
//         if (resolved) return resolved;
//       }
//       return canonicalOwnerKey(text, employeeRows);
//     };
//     // Same rule as DashboardOverview: Active + Eligible rows, grouped by
//     // the Appraisal Sheet Tech-Ed assignment.
//     const dashboardCurrentCounts = new Map();
//     dashboardRows.forEach((employee) => {
//       if (
//         String(employee.status || "")
//           .trim()
//           .toLowerCase() !== "active" ||
//         String(employee.eligibility || "")
//           .trim()
//           .toLowerCase() !== "eligible"
//       )
//         return;
//       const key = resolveTechOwnerKey(employee.appraiserTechED || "");
//       if (key)
//         dashboardCurrentCounts.set(
//           key,
//           (dashboardCurrentCounts.get(key) || 0) + 1,
//         );
//     });
//     (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
//       const assignedOwner = employee.appraiser_tech_ed_appraisal_sheet || "";
//       const key = resolveTechOwnerKey(assignedOwner);
//       if (!key) return;
//       // Budget headcount follows appraisal eligibility, not the total Employee
//       // Master roster. Keep status and eligibility independent when both exist.
//       const eligibility = String(
//         [
//           employee.eligibility,
//           employee.eligible_status,
//           employee.eligibility_status,
//           employee.eligible,
//         ].find(
//           (value) =>
//             value !== null &&
//             value !== undefined &&
//             String(value).trim() !== "",
//         ) ?? "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       // Budget headcount includes employees only when BOTH Employee Master
//       // conditions are satisfied: Active status and Eligible eligibility.
//       const status = String(
//         employee.emp_status ??
//           employee.status ??
//           employee.employee_status ??
//           "",
//       )
//         .trim()
//         .toLowerCase();
//       const isActive = status === "active";
//       const isEligible = ["eligible", "yes", "true", "1"].includes(eligibility);
//       const inAppraisalSheet =
//         employee.in_appraisal_sheet === true ||
//         String(employee.in_appraisal_sheet ?? "")
//           .trim()
//           .toLowerCase() === "true" ||
//         String(employee.in_appraisal_sheet ?? "").trim() === "1";
//       const eligible = isActive && isEligible && inAppraisalSheet;

//       const employeeId = normalizeOwnerKey(
//         employee.emp_id ||
//           employee.employee_id ||
//           employee.employeeId ||
//           employee.employee_id_text ||
//           "",
//       );
//       const employeeCountKey =
//         key +
//         "::" +
//         (employeeId ||
//           normalizeOwnerKey(
//             employee.row_id || employee.ROWID || employee.id || "",
//           ));
//       if (eligible && !countedEligibleEmployees.has(employeeCountKey)) {
//         employeeCounts.set(key, (employeeCounts.get(key) || 0) + 1);
//         countedEligibleEmployees.add(employeeCountKey);
//       }

//       // Budget Master must use the prior-year expense base calculated by the
//       // Budget Master API (previous base pay + previous hike/PB/RB/JB).
//       // Do not rebuild it from current annual pay + allocated PB.
//       const serverBase = employee.budget_base ?? employee.budgetBase;
//       const hasServerBase =
//         serverBase !== null &&
//         serverBase !== undefined &&
//         String(serverBase).trim() !== "";
//       const base = hasServerBase
//         ? amount(serverBase)
//         : amount(
//             employee.previous_year_base_pay ??
//               employee.previousYearBasePay ??
//               employee.last_year_base_pay ??
//               employee.lastYearBasePay ??
//               employee.previous_annual_base_pay,
//           ) +
//           amount(
//             employee.previous_year_hike_amount ??
//               employee.previousYearHikeAmount ??
//               employee.previous_hike_amount ??
//               employee.last_year_hike_amount,
//           ) +
//           amount(
//             employee.previous_year_performance_bonus ??
//               employee.previous_year_pb ??
//               employee.previous_pb ??
//               employee.pb_to_be_paid ??
//               employee.pbToBePaid,
//           ) +
//           amount(
//             employee.previous_year_retention_bonus ??
//               employee.previous_year_rb ??
//               employee.previous_rb ??
//               employee.rb_to_be_paid ??
//               employee.rbToBePaid,
//           ) +
//           amount(
//             employee.previous_year_joining_bonus ??
//               employee.previous_year_jb ??
//               employee.previous_joining_bonus ??
//               employee.joining_bonus_previous_year,
//           );
//       // Only eligible, active employees contribute to fallback team bases.
//       if (eligible)
//         employeeBases.set(key, (employeeBases.get(key) || 0) + base);
//     });

//     const nextRows = [];
//     const seenOwners = new Set();
//     (Array.isArray(budgetDistributionRows) ? budgetDistributionRows : [])
//       .filter(
//         (row) =>
//           Boolean(selectedCycle) &&
//           String(row.appraisal_cycle_id) === String(selectedCycle),
//       )
//       .forEach((row) => {
//         const owner = row.appraiser_tech_ed_id || "";
//         const key = resolveTechOwnerKey(owner);
//         if (!key || !ownerValues.has(key)) return;
//         // Multiple legacy records may point to the same Tech-Ed using ROWID,
//         // employee ID, or label. Keep one display row per canonical roster key.
//         if (seenOwners.has(key)) {
//           const existing = nextRows.find((item) => item.canonicalKey === key);
//           if (existing) {
//             existing.pct = amount(row.percentage);
//             existing.base =
//               row.budget_base !== null &&
//               row.budget_base !== undefined &&
//               String(row.budget_base).trim() !== ""
//                 ? amount(row.budget_base)
//                 : existing.base;
//             existing.pctSet =
//               row.percentage !== null &&
//               row.percentage !== undefined &&
//               String(row.percentage).trim() !== "";
//             Object.assign(
//               existing,
//               deriveRowBudgets(
//                 existing.base,
//                 existing.pct,
//                 existing.pctSet,
//                 amount(row.calculated_budget),
//               ),
//             );
//             const currentCountValue = dashboardCurrentCounts.get(key) || 0;
//             const liveCount =
//               currentCountValue !== null &&
//               currentCountValue !== undefined &&
//               String(currentCountValue).trim() !== ""
//                 ? amount(currentCountValue)
//                 : employeeCounts.get(key) || 0;
//             const originalCountValue = row.original_headcount;
//             const savedCount = origSnap[selectedCycle]?.teCount?.[key];
//             const legacyCount = row.headcount;
//             const hasApiCount =
//               originalCountValue !== null &&
//               originalCountValue !== undefined &&
//               String(originalCountValue).trim() !== "" &&
//               (amount(originalCountValue) > 0 || liveCount === 0);
//             const hasLegacyCount =
//               legacyCount !== null &&
//               legacyCount !== undefined &&
//               String(legacyCount).trim() !== "" &&
//               Number(legacyCount) > 0;
//             const hasLocalCount =
//               savedCount !== null &&
//               savedCount !== undefined &&
//               Number.isFinite(Number(savedCount)) &&
//               (Number(savedCount) > 0 || liveCount === 0);
//             // If a previous bad frontend snapshot stored today's live count,
//             // recover the older baseline from the legacy headcount field.
//             const localLooksLikeLive =
//               hasLocalCount && Number(savedCount) === liveCount;
//             const useLegacyMigration =
//               !hasApiCount &&
//               hasLegacyCount &&
//               (!hasLocalCount || localLooksLikeLive) &&
//               Number(legacyCount) !== liveCount;
//             existing.team0 = useLegacyMigration
//               ? amount(legacyCount)
//               : hasLocalCount
//                 ? amount(savedCount)
//                 : hasApiCount
//                   ? amount(originalCountValue)
//                   : existing.originalCountIsSet
//                     ? existing.team0
//                     : existing.team0 > 0
//                       ? existing.team0
//                       : 0;
//             existing.originalCountIsSet = Boolean(
//               existing.originalCountIsSet ||
//               hasApiCount ||
//               hasLegacyCount ||
//               hasLocalCount,
//             );
//             existing.originalCountNeedsMigration = useLegacyMigration;
//             existing.team = liveCount;
//             existing.id = row.id || existing.id;
//           }
//           return;
//         }
//         const calculated = amount(row.calculated_budget);
//         const assignedCount = employeeCounts.get(key) || 0;
//         // Current Count always follows the live Appraisal Sheet roster.
//         const currentCountValue = dashboardCurrentCounts.get(key) || 0;
//         const currentCount =
//           currentCountValue !== null &&
//           currentCountValue !== undefined &&
//           String(currentCountValue).trim() !== ""
//             ? amount(currentCountValue)
//             : assignedCount;
//         const originalCountValue = row.original_headcount;
//         const savedCount = origSnap[selectedCycle]?.teCount?.[key];
//         const legacyCount = row.headcount;
//         const hasApiCount =
//           originalCountValue !== null &&
//           originalCountValue !== undefined &&
//           String(originalCountValue).trim() !== "" &&
//           (amount(originalCountValue) > 0 || currentCount === 0);
//         const hasLegacyCount =
//           legacyCount !== null &&
//           legacyCount !== undefined &&
//           String(legacyCount).trim() !== "" &&
//           Number(legacyCount) > 0;
//         const hasLocalCount =
//           savedCount !== null &&
//           savedCount !== undefined &&
//           Number.isFinite(Number(savedCount)) &&
//           (Number(savedCount) > 0 || currentCount === 0);
//         const localLooksLikeLive =
//           hasLocalCount && Number(savedCount) === currentCount;
//         const useLegacyMigration =
//           !hasApiCount &&
//           hasLegacyCount &&
//           (!hasLocalCount || localLooksLikeLive) &&
//           Number(legacyCount) !== currentCount;
//         const originalCountIsSet =
//           hasApiCount || hasLegacyCount || hasLocalCount;
//         const originalCount = useLegacyMigration
//           ? amount(legacyCount)
//           : hasLocalCount
//             ? amount(savedCount)
//             : hasApiCount
//               ? amount(originalCountValue)
//               : // Nothing saved anywhere yet: the baseline is the roster at first
//                 // allocation. Seed it once from today's count; the snapshot effect
//                 // below then freezes it, so later changes move Current Count only.
//                 row.percentage !== null &&
//                   row.percentage !== undefined &&
//                   String(row.percentage).trim() !== ""
//                 ? currentCount
//                 : 0;
//         const storedBase =
//           row.budget_base !== null &&
//           row.budget_base !== undefined &&
//           String(row.budget_base).trim() !== ""
//             ? amount(row.budget_base)
//             : null;
//         const rowPctSet =
//           row.percentage !== null &&
//           row.percentage !== undefined &&
//           String(row.percentage).trim() !== "";
//         const rowBase =
//           storedBase !== null
//             ? storedBase
//             : employeeBases.get(key) ||
//               (Number(row.percentage)
//                 ? (calculated * 100) / Number(row.percentage)
//                 : calculated);
//         nextRows.push({
//           id: row.id || "tech-ed-" + key,
//           canonicalKey: key,
//           name: ownerValues.get(key) || ownerName(owner, employeeRows),
//           pct: amount(row.percentage),
//           pctSet:
//             row.percentage !== null &&
//             row.percentage !== undefined &&
//             String(row.percentage).trim() !== "",
//           // budgetmasterapi calculates this base from the cycle's eligible roster;
//           // prefer it over the all-employee API roster to avoid inflating Org Base.
//           base: rowBase,
//           ...deriveRowBudgets(
//             rowBase,
//             amount(row.percentage),
//             rowPctSet,
//             calculated,
//           ),
//           team0: originalCount,
//           team: currentCount,
//           originalCountIsSet,
//           originalCountNeedsMigration: useLegacyMigration,
//           lastChanged: "—",
//         });
//         seenOwners.add(key);
//       });

//     // Appraisal Sheet is the source of truth for the Tech-ED assignments.
//     // Include every assigned Tech-ED even if no Budget_Distribution row exists yet.
//     ownerValues.forEach((owner, key) => {
//       if (seenOwners.has(key)) return;
//       const label = ownerName(owner, employeeRows);
//       nextRows.push({
//         id: "tech-ed-" + key,
//         canonicalKey: key,
//         name: label,
//         pct: amount(selectedMaster?.budget_percentage),
//         pctSet: false,
//         base: employeeBases.get(key) || 0,
//         original: selectedMaster?.budget_percentage_is_set
//           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
//           : 0,
//         updated: selectedMaster?.budget_percentage_is_set
//           ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
//           : 0,
//         // This is only a provisional row; Original Count must come from the
//         // backend's first saved allocation snapshot, not today's live count.
//         team0: 0,
//         team: dashboardCurrentCounts.get(key) || 0,
//         originalCountIsSet: false,
//         lastChanged: "—",
//       });
//       seenOwners.add(key);
//     });

//     nextRows.sort((a, b) => a.name.localeCompare(b.name));
//     setRows(nextRows);
//     if (selectedMaster?.budget_percentage_is_set) {
//       setOrgPct(String(Number(selectedMaster.budget_percentage)));
//     } else {
//       setOrgPct("");
//     }
//   }, [
//     budgetDistributionRows,
//     budgetMasterRows,
//     employeeRows,
//     techEdOwners,
//     dashboardRows,
//     selectedCycle,
//     selectedMaster?.budget_percentage,
//     origSnap,
//   ]);

//   // budgetmasterapi calculates this cycle's Org Base from the explicit
//   // Eligibility_List decisions. Prefer that authoritative total over the full
//   // employee roster or a roll-up that could omit eligible employees without a
//   // Tech-Ed assignment. Fall back to unique Tech-Ed bases only if absent.
//   const orgBaseFromRoster = useMemo(() => {
//     const savedBase = selectedMaster?.org_budget_base;
//     if (
//       savedBase !== null &&
//       savedBase !== undefined &&
//       String(savedBase).trim() !== ""
//     ) {
//       return amount(savedBase);
//     }
//     return rows.reduce((sum, row) => sum + amount(row.base), 0);
//   }, [selectedMaster?.org_budget_base, rows]);

//   const total = useMemo(
//     () =>
//       rows.reduce(
//         (s, r) => ({
//           base: s.base + r.base,
//           original: s.original + r.original,
//           updated: s.updated + r.updated,
//           team0: s.team0 + r.team0,
//           team: s.team + r.team,
//         }),
//         { base: 0, original: 0, updated: 0, team0: 0, team: 0 },
//       ),
//     [rows],
//   );

//   // The API handles legacy schemas. Never substitute a live/current count.
//   const orgOriginalCountValue = selectedMaster?.original_headcount;
//   const orgCurrentCountValue =
//     selectedMaster?.current_headcount !== null &&
//     selectedMaster?.current_headcount !== undefined &&
//     String(selectedMaster.current_headcount).trim() !== ""
//       ? selectedMaster.current_headcount
//       : total.team;
//   const orgRosterCurrentCount = useMemo(() => {
//     const ids = new Set();
//     (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
//       const inSheet =
//         employee.in_appraisal_sheet === true ||
//         String(employee.in_appraisal_sheet ?? "")
//           .trim()
//           .toLowerCase() === "true" ||
//         String(employee.in_appraisal_sheet ?? "").trim() === "1";
//       const status = String(
//         employee.emp_status ??
//           employee.status ??
//           employee.employee_status ??
//           "",
//       )
//         .trim()
//         .toLowerCase();
//       const eligibility = String(
//         [
//           employee.eligibility,
//           employee.eligible_status,
//           employee.eligibility_status,
//           employee.eligible,
//         ].find(
//           (value) =>
//             value !== null &&
//             value !== undefined &&
//             String(value).trim() !== "",
//         ) ?? "",
//       )
//         .trim()
//         .toLowerCase()
//         .replace(/[ _-]+/g, "");
//       if (
//         !inSheet ||
//         status !== "active" ||
//         !["eligible", "yes", "true", "1"].includes(eligibility)
//       )
//         return;
//       const id = normalizeOwnerKey(
//         employee.emp_id ||
//           employee.employee_id ||
//           employee.employeeId ||
//           employee.employee_id_text ||
//           "",
//       );
//       if (id) ids.add(id);
//     });
//     return ids.size;
//   }, [employeeRows]);
//   const localOrgOriginalCount = origSnap[selectedCycle]?.orgCount;
//   const orgOriginalCount =
//     localOrgOriginalCount !== null &&
//     localOrgOriginalCount !== undefined &&
//     Number.isFinite(Number(localOrgOriginalCount))
//       ? amount(localOrgOriginalCount)
//       : orgOriginalCountValue !== null &&
//           orgOriginalCountValue !== undefined &&
//           String(orgOriginalCountValue).trim() !== ""
//         ? amount(orgOriginalCountValue)
//         : total.team0;
//   const orgCurrentCount =
//     orgCurrentCountValue !== null &&
//     orgCurrentCountValue !== undefined &&
//     String(orgCurrentCountValue).trim() !== ""
//       ? amount(orgCurrentCountValue)
//       : employeeRows.length
//         ? orgRosterCurrentCount
//         : amount(total.team);

//   // Saved Tech-Ed percentages remain independent of future Org % changes.
//   const previewPct = (row) => {
//     if (Object.prototype.hasOwnProperty.call(pending, row.name))
//       return Number(pending[row.name]);
//     if (Object.prototype.hasOwnProperty.call(staged, row.name))
//       return Number(staged[row.name]);
//     // An unset Tech-Ed percentage inherits the Org % on first allocation.
//     if (!row.pctSet)
//       return orgPct !== ""
//         ? amount(orgPct)
//         : amount(selectedMaster?.budget_percentage);
//     return amount(row.pct);
//   };

//   const previewBudget = (row) => bud(row.base, previewPct(row));
//   // The API exposes org_budget_base as the LIVE eligible prior-cycle CTC sum.
//   // calculated_budget is the original budget captured on the first applied Org %;
//   // do not invalidate that snapshot just because payroll/eligibility changed later.
//   const savedOrgOriginal = snapshotBudget(
//     selectedMaster?.calculated_budget,
//     orgBaseFromRoster,
//   );
//   const orgApplied = Boolean(selectedMaster?.budget_percentage_is_set);
//   const savedOrgPct = amount(selectedMaster?.budget_percentage);
//   const orgBase = orgBaseFromRoster;
//   const effectiveOrgPct = orgPct === "" ? savedOrgPct : amount(orgPct);
//   const orgPctEntered = orgApplied || orgPct !== "";
//   // Org budget = org base x Org % / 100.
//   const previewOrgBudget = orgPctEntered ? bud(orgBase, effectiveOrgPct) : 0;
//   const savedOrgUpdated = orgApplied ? bud(orgBase, savedOrgPct) : 0;
//   // Original = snapshot from the first applied Org %.
//   const hasValidOrgSnapshot = orgApplied && savedOrgOriginal > 0;
//   const derivedOrgOriginal = hasValidOrgSnapshot
//     ? savedOrgOriginal
//     : orgApplied
//       ? savedOrgUpdated
//       : previewOrgBudget;
//   // First-marked budgets kept in this browser win over server recalculations.
//   const cycleSnap = origSnap[selectedCycle] || {};
//   const originalOrgBudget =
//     orgApplied && cycleSnap.org > 0 ? cycleSnap.org : derivedOrgOriginal;
//   const rowOriginal = (row) => {
//     const kept = cycleSnap.te && cycleSnap.te[row.canonicalKey];
//     return kept > 0 ? kept : row.original;
//   };
//   // Capture anything not yet kept (first time it is seen with a % applied).
//   useEffect(() => {
//     if (!selectedCycle || !orgApplied) return;
//     const current = origSnap[selectedCycle] || {};
//     const next = {
//       org: current.org,
//       te: { ...(current.te || {}) },
//       orgCount: current.orgCount,
//       teCount: { ...(current.teCount || {}) },
//     };
//     let changed = false;
//     if (!(next.org > 0) && derivedOrgOriginal > 0) {
//       next.org = derivedOrgOriginal;
//       changed = true;
//     }
//     // Org Original Count: freeze once (stored baseline, else today's count).
//     const orgSeed =
//       amount(selectedMaster?.original_headcount) > 0
//         ? amount(selectedMaster?.original_headcount)
//         : amount(orgCurrentCount);
//     if (!(Number(next.orgCount) > 0) && orgSeed > 0) {
//       next.orgCount = orgSeed;
//       changed = true;
//     }
//     rows.forEach((row) => {
//       if (row.pctSet && !(next.te[row.canonicalKey] > 0) && row.original > 0) {
//         next.te[row.canonicalKey] = row.original;
//         changed = true;
//       }
//       // Count snapshots are frontend-only and captured once after the first
//       // allocation. Later roster/delegation changes update Current Count only.
//       // Migrate only a known baseline. Never seed Original Count from the
//       // live team size on page load; that caused 202 -> 512 to become 512 -> 512.
//       const hasStoredCount =
//         Number.isFinite(Number(next.teCount[row.canonicalKey])) &&
//         next.teCount[row.canonicalKey] !== null &&
//         next.teCount[row.canonicalKey] !== undefined &&
//         (Number(next.teCount[row.canonicalKey]) > 0 || row.team === 0);
//       if (
//         row.pctSet &&
//         row.team0 > 0 &&
//         (row.originalCountNeedsMigration || !hasStoredCount)
//       ) {
//         next.teCount[row.canonicalKey] = amount(row.team0);
//         changed = true;
//       }
//     });
//     if (changed) {
//       const all = { ...origSnap, [selectedCycle]: next };
//       setOrigSnap(all);
//       writeOriginalSnapshots(all);
//     }
//   }, [
//     selectedCycle,
//     orgApplied,
//     derivedOrgOriginal,
//     rows,
//     orgCurrentCount,
//     origSnap,
//   ]);
//   const orgPending =
//     orgPct !== "" &&
//     !!selectedMaster &&
//     amount(orgPct) !== Number(selectedMaster.budget_percentage || 0);
//   const draftCount = rows.filter(
//     (row) =>
//       Object.prototype.hasOwnProperty.call(pending, row.name) &&
//       Number(pending[row.name]) !== Number(staged[row.name] ?? row.pct),
//   ).length;
//   const stagedCount = rows.filter(
//     (row) =>
//       Object.prototype.hasOwnProperty.call(staged, row.name) &&
//       Number(staged[row.name]) !== Number(row.pct),
//   ).length;
//   const pendingCount = draftCount + (orgPending ? 1 : 0);
//   const previewTotal = rows.reduce((s, r) => s + previewBudget(r), 0);

//   async function applyOrgPercentage() {
//     const org = Number(orgPct);
//     const cycleId = String(
//       selectedCycle ||
//         activeCycle?.id ||
//         activeCycle?.appraisal_cycle_id ||
//         activeCycle?.ROWID ||
//         "",
//     ).trim();
//     if (!cycleId) {
//       setError("Select an appraisal cycle before applying the Org %.");
//       return;
//     }
//     if (!Number.isFinite(org) || org < 0 || org > 100) {
//       setError("Enter a valid Org % between 0 and 100.");
//       return;
//     }
//     if (orgApplied && org === savedOrgPct) {
//       setError("Org % is unchanged. Enter a different % to apply.");
//       return;
//     }
//     if (draftCount || stagedCount) {
//       setError(
//         "Apply, publish, or discard Tech-ED edits before changing the organization percentage.",
//       );
//       return;
//     }
//     setSavingOrg(true);
//     setError("");
//     const orgBase = orgBaseFromRoster;
//     const originalBudget =
//       orgApplied && cycleSnap.org > 0
//         ? cycleSnap.org
//         : hasValidOrgSnapshot
//           ? savedOrgOriginal
//           : bud(orgBase, org);
//     const updatedBudget = bud(orgBase, org);
//     const previousOrgPct = amount(selectedMaster?.budget_percentage);
//     // "Before" = the Org budget currently in force (base x last saved %), not the
//     // figure stored by the server, which may still use the older formula.
//     const previousOrgBudget = orgApplied ? savedOrgUpdated : 0;
//     const actor = String(
//       currentUser.name || currentUser.email || "Unknown user",
//     );
//     const reason =
//       String(orgReason || "").trim() || "Org budget percentage updated";
//     try {
//       await updateBudget(
//         selectedMaster?.id || "",
//         {
//           appraisal_cycle_id: cycleId,
//           budget_percentage: org,
//           org_budget_base: orgBase,
//           calculated_budget: originalBudget,
//           applied_budget: updatedBudget,
//           budget_utilized: amount(selectedMaster?.budget_utilized),
//         },
//         "master",
//         false,
//       );
//       recordBudgetAudit("org", [
//         {
//           date: new Date().toISOString().slice(0, 10),
//           time: new Date().toLocaleTimeString(),
//           owner: "Org",
//           from: orgApplied ? previousOrgPct : null,
//           to: org,
//           before: orgApplied ? previousOrgBudget : null,
//           after: updatedBudget,
//           by: actor,
//           reason,
//           cycleId,
//         },
//       ]);

//       // Update inherited Tech-Ed rows only. A separately configured override must
//       // remain untouched when HR changes the organization default.
//       const inheritedRows = rows.filter(
//         (row) =>
//           !row.pctSet || Math.abs(amount(row.pct) - previousOrgPct) < 0.0001,
//       );
//       await Promise.all(
//         inheritedRows.map((row) =>
//           updateBudget(
//             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
//             {
//               appraisal_cycle_id: cycleId,
//               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
//                 .trim()
//                 .split(/\s+-\s+/)[0]
//                 .slice(0, 20),
//               percentage: org,
//               budget_base: row.base,
//               calculated_budget: rowOriginal(row) || bud(row.base, org),
//               applied_budget: bud(row.base, org),
//             },
//             "distribution",
//             false,
//           ),
//         ),
//       );
//       await reloadBudget();
//       setOrgReason("");
//     } catch (saveError) {
//       setError(
//         saveError.message || "Org % and appraisal cycle could not be saved.",
//       );
//     } finally {
//       setSavingOrg(false);
//     }
//   }

//   function setRowPct(name, value) {
//     setPending((p) => ({ ...p, [name]: value }));
//   }

//   // "% for all": drive every Tech-Ed row's pending percentage from one field.
//   // Rows that already sit at that percentage are left alone.
//   function applyPctToAll(value) {
//     setAllPct(value);
//     if (value === "") {
//       setPending({});
//       return;
//     }
//     const next = {};
//     rows.forEach((row) => {
//       if (Number(value) !== Number(staged[row.name] ?? row.pct))
//         next[row.name] = value;
//     });
//     setPending(next);
//   }

//   function resetRow(name) {
//     const value = orgPct;
//     const row = rows.find((r) => r.name === name);
//     if (Number(value) === row?.pct) {
//       setPending((p) => {
//         const n = { ...p };
//         delete n[name];
//         return n;
//       });
//       setOverrides((o) => {
//         const n = { ...o };
//         delete n[name];
//         return n;
//       });
//     } else {
//       setPending((p) => ({ ...p, [name]: value }));
//     }
//   }

//   function discard() {
//     setPending({});
//     setStaged({});
//     setStagedReasons({});
//     setRowReasons({});
//     setAllPct("");
//     setError("");
//   }

//   // apply()          -> "Apply all": stage every pending Tech-Ed edit.
//   // apply("<name>")  -> row "Update": stage just that Tech-Ed's edit.
//   async function apply(onlyName) {
//     const target = typeof onlyName === "string" ? onlyName : null;
//     if (
//       !draftCount ||
//       (target && !Object.prototype.hasOwnProperty.call(pending, target))
//     ) {
//       setError(
//         "Make a Tech-ED percentage change before selecting Apply changes.",
//       );
//       return;
//     }
//     const invalid = rows.find((row) => {
//       const value = previewPct(row);
//       return !Number.isFinite(value) || value < 0 || value > 100;
//     });
//     if (invalid) {
//       setError(
//         "Not applied. " +
//           invalid.name +
//           ": enter a valid percentage between 0 and 100.",
//       );
//       return;
//     }

//     const org =
//       orgPct !== ""
//         ? amount(orgPct)
//         : amount(selectedMaster?.budget_percentage);
//     const available = bud(orgBaseFromRoster, org);
//     if (previewTotal > available + 0.5) {
//       setError(
//         "Not applied. Tech-ED Updated Budgets total " +
//           money(previewTotal) +
//           ", which exceeds the Org Updated Budget of " +
//           money(available) +
//           ". Reduce one or more Tech-ED percentages.",
//       );
//       return;
//     }

//     const updates = rows.filter(
//       (row) =>
//         Object.prototype.hasOwnProperty.call(pending, row.name) &&
//         (!target || row.name === target),
//     );
//     const reasonFor = (row) =>
//       String(rowReasons[row.name] || "").trim() ||
//       (Number(pending[row.name]) === org ? "Reset to org %" : "Override");
//     setStaged((previous) => {
//       const next = { ...previous };
//       updates.forEach((row) => {
//         next[row.name] = Number(pending[row.name]);
//       });
//       return next;
//     });
//     setStagedReasons((previous) => {
//       const next = { ...previous };
//       updates.forEach((row) => {
//         next[row.name] = reasonFor(row);
//       });
//       return next;
//     });
//     setPending((previous) => {
//       if (!target) return {};
//       const next = { ...previous };
//       delete next[target];
//       return next;
//     });
//     setRowReasons((previous) => {
//       if (!target) return {};
//       const next = { ...previous };
//       delete next[target];
//       return next;
//     });
//     if (!target) setAllPct("");
//     setError("");
//     // Apply is intentionally a staging step; the database changes only on Publish.
//     // Reload server data after Apply as requested, without dropping the staged preview.
//     await reloadBudget();
//   }

//   // publishChanges()          -> "Publish all": publish every staged Tech-Ed edit.
//   // publishChanges("<name>")  -> row "Publish": publish just that Tech-Ed's edit.
//   async function publishChanges(onlyName) {
//     const target = typeof onlyName === "string" ? onlyName : null;
//     if (!stagedCount) {
//       setError("Apply at least one percentage change before publishing.");
//       return;
//     }
//     if (
//       target
//         ? Object.prototype.hasOwnProperty.call(pending, target)
//         : draftCount
//     ) {
//       setError("Apply pending edits before publishing staged changes.");
//       return;
//     }
//     const cycleId = String(
//       selectedCycle ||
//         activeCycle?.id ||
//         activeCycle?.appraisal_cycle_id ||
//         activeCycle?.ROWID ||
//         "",
//     ).trim();
//     if (!cycleId) {
//       setError("Select an appraisal cycle before publishing budget changes.");
//       return;
//     }
//     setSavingOrg(true);
//     setError("");
//     try {
//       const toPublish = rows.filter(
//         (row) =>
//           Object.prototype.hasOwnProperty.call(staged, row.name) &&
//           (!target || row.name === target),
//       );
//       const actor = String(
//         currentUser.name || currentUser.email || "Unknown user",
//       );
//       const publishedAt = new Date();
//       await Promise.all(
//         toPublish.map((row) => {
//           const pct = Number(staged[row.name]);
//           const budget = bud(row.base, pct);
//           return updateBudget(
//             row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
//             {
//               appraisal_cycle_id: cycleId,
//               appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
//                 .trim()
//                 .split(/\\s+-\\s+/)[0]
//                 .slice(0, 20),
//               percentage: pct,
//               budget_base: row.base,
//               calculated_budget: String(row.id || "").startsWith("tech-ed-")
//                 ? budget
//                 : rowOriginal(row) || budget,
//               applied_budget: budget,
//               change_reason:
//                 stagedReasons[row.name] || "Budget percentage published",
//             },
//             "distribution",
//             false,
//           );
//         }),
//       );
//       recordBudgetAudit(
//         "techEd",
//         toPublish.map((row) => {
//           const pct = Number(staged[row.name]);
//           return {
//             date: publishedAt.toISOString().slice(0, 10),
//             time: publishedAt.toLocaleTimeString(),
//             owner: row.name,
//             // First % for this Tech ED has no "old" value.
//             from: row.pctSet ? amount(row.pct) : null,
//             to: pct,
//             before: row.pctSet ? bud(row.base, row.pct) : null,
//             after: bud(row.base, pct),
//             by: actor,
//             reason: stagedReasons[row.name] || "Budget percentage published",
//             cycleId,
//           };
//         }),
//       );
//       await reloadBudget();
//       setOverrides((previous) => {
//         const next = { ...previous };
//         toPublish.forEach((row) => {
//           if (
//             Number(staged[row.name]) ===
//             amount(orgPct !== "" ? orgPct : selectedMaster?.budget_percentage)
//           )
//             delete next[row.name];
//           else next[row.name] = true;
//         });
//         return next;
//       });
//       if (target) {
//         setStaged((previous) => {
//           const next = { ...previous };
//           delete next[target];
//           return next;
//         });
//         setStagedReasons((previous) => {
//           const next = { ...previous };
//           delete next[target];
//           return next;
//         });
//       } else {
//         setStaged({});
//         setStagedReasons({});
//         setPending({});
//         setRowReasons({});
//         setAllPct("");
//       }
//       setError("");
//     } catch (saveError) {
//       setError(saveError.message || "Budget changes could not be published.");
//     } finally {
//       setSavingOrg(false);
//     }
//   }

//   // Updated = the saved Org budget; a pending Org % shows as "After pending".
//   const displayedOrgUpdated = savedOrgUpdated;
//   // Text shown in each filterable column (used by the column menu).
//   const cellText = (row, col) => {
//     switch (col) {
//       case 0:
//         return String(row.name || "");
//       case 1:
//         return money(row.base);
//       case 2:
//         return String(previewPct(row));
//       case 3:
//         return money(previewBudget(row));
//       case 4:
//         return money(rowOriginal(row));
//       case 5:
//         return money(row.updated);
//       case 6:
//         return String(row.team0);
//       case 7:
//         return String(row.team);
//       default:
//         return "";
//     }
//   };
//   const visibleRows = (() => {
//     const filterEntries = Object.entries(gridFilters);
//     let list = rows.filter((row) =>
//       filterEntries.every(([col, f]) =>
//         passesColumnFilter(f, cellText(row, Number(col))),
//       ),
//     );
//     if (gridSort) {
//       list = [...list].sort(
//         (a, b) =>
//           compareCells(cellText(a, gridSort.c), cellText(b, gridSort.c)) *
//           gridSort.d,
//       );
//     }
//     return list;
//   })();
//   const visibleTotal = visibleRows.reduce(
//     (s2, r) => ({
//       base: s2.base + r.base,
//       budget: s2.budget + previewBudget(r),
//       original: s2.original + rowOriginal(r),
//       updated: s2.updated + r.updated,
//       team0: s2.team0 + r.team0,
//       team: s2.team + r.team,
//     }),
//     { base: 0, budget: 0, original: 0, updated: 0, team0: 0, team: 0 },
//   );
//   function openColMenu(event, col) {
//     const rect = event.currentTarget.getBoundingClientRect();
//     setColMenu((current) =>
//       current && current.c === col
//         ? null
//         : {
//             c: col,
//             rect: { left: rect.left, bottom: rect.bottom },
//             values: [...new Set(rows.map((row) => cellText(row, col)))].sort(
//               compareCells,
//             ),
//           },
//     );
//   }

//   const wrapStyle = (col) =>
//     gridWrap[col] === false
//       ? { whiteSpace: "nowrap" }
//       : { whiteSpace: "normal" };
//   const displayedUtilized = amount(
//     selectedMaster?.budget_utilized ?? selectedMaster?.total_utilization,
//   );
//   // Allotted = Tech ED budgets already applied (saved or applied-not-published).
//   const appliedTotal = rows.reduce((sum, row) => {
//     const appliedPct = Object.prototype.hasOwnProperty.call(staged, row.name)
//       ? Number(staged[row.name])
//       : row.pctSet
//         ? amount(row.pct)
//         : 0;
//     return sum + bud(row.base, appliedPct);
//   }, 0);
//   const availableAfterAllocation =
//     (orgPending ? previewOrgBudget : displayedOrgUpdated) - previewTotal;

//   // Presentation-only flags. The Tech-Ed list is shown once an Org % has been saved.
//   const cycleLabel = cycleLoading
//     ? "Loading…"
//     : activeCycle?.name ||
//       selectedMaster?.appraisal_cycle_name ||
//       "No active cycle";

//   const notPublishedCount = rows.filter((row) => !row.pctSet).length;
//   const stripMessage = orgPending
//     ? "Org % change not applied yet (use Apply org %)"
//     : draftCount
//       ? draftCount + " pending change" + (draftCount > 1 ? "s" : "")
//       : "No pending changes";

//   return (
//     <div className="bm-root">
//       <style>{BUDGET_MASTER_CSS}</style>
//       <div className="bm-sheet">
//         {budgetError || budgetWarning ? (
//           <div role="alert" className="bm-alert bm-alert-warning">
//             {budgetError ? (
//               <div>
//                 <b>Budget data could not be loaded:</b> {budgetError}
//               </div>
//             ) : null}
//             {budgetWarning ? (
//               <div>
//                 <b>Budget base:</b> {budgetWarning}
//               </div>
//             ) : null}
//           </div>
//         ) : null}
//         {error ? (
//           <div role="alert" className="bm-alert bm-alert-error">
//             <span>{error}</span>
//             <button type="button" onClick={() => setError("")}>
//               Dismiss ×
//             </button>
//           </div>
//         ) : null}

//         <div className="bm-pans">
//           <div className="bm-pan">
//             <div className="bm-pan-head">
//               <b>Org Budget</b>
//               <span className="bm-mut">
//                 Cycle: <b>{cycleLabel}</b>
//               </span>
//             </div>
//             <div className="bm-pan-row">
//               <label>
//                 <small>Org %</small>
//                 <input
//                   className={"bm-pin bm-pin-big" + (orgPending ? " ed" : "")}
//                   type="number"
//                   min="0"
//                   max="100"
//                   step="0.1"
//                   placeholder="0.00"
//                   value={orgPct}
//                   disabled={!canConfig || savingOrg}
//                   onFocus={selectOnFocus}
//                   onChange={(e) => setOrgPct(e.target.value)}
//                   aria-label="Organization budget percentage"
//                 />
//               </label>
//               <label className="bm-grow">
//                 <small>Reason</small>
//                 <input
//                   className="bm-txt"
//                   type="text"
//                   placeholder="Reason"
//                   value={orgReason}
//                   disabled={!canConfig || savingOrg}
//                   onChange={(e) => setOrgReason(e.target.value)}
//                   aria-label="Reason for organization percentage"
//                 />
//               </label>
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={
//                   !canConfig || savingOrg || cycleLoading || !activeCycle
//                 }
//                 onClick={applyOrgPercentage}
//               >
//                 {savingOrg ? "Saving…" : "Apply org %"}
//               </button>
//             </div>
//           </div>

//           <div className="bm-pan">
//             <div className="bm-pan-head">
//               <b>Tech-ED Budget</b>
//               <span className="bm-mut">Same % for every Tech-ED</span>
//             </div>
//             <div className="bm-pan-row">
//               <label>
//                 <small>% for all</small>
//                 <input
//                   className="bm-pin bm-pin-big"
//                   type="number"
//                   min="0"
//                   max="100"
//                   step="0.1"
//                   placeholder="%"
//                   value={allPct}
//                   disabled={!canConfig || !orgApplied || savingOrg}
//                   onFocus={selectOnFocus}
//                   onChange={(e) => applyPctToAll(e.target.value)}
//                   aria-label="Percentage for all Tech-EDs"
//                 />
//               </label>
//               <span className="bm-hint"></span>
//               <button
//                 type="button"
//                 className="bm-btn"
//                 disabled={!canConfig || (!pendingCount && !stagedCount)}
//                 onClick={discard}
//               >
//                 Discard
//               </button>
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={!canConfig || !orgApplied || !draftCount || savingOrg}
//                 onClick={() => apply()}
//               >
//                 Apply all
//               </button>
//               <button
//                 type="button"
//                 className="bm-btn bm-btn-main"
//                 disabled={
//                   !canConfig ||
//                   !orgApplied ||
//                   !stagedCount ||
//                   draftCount > 0 ||
//                   savingOrg
//                 }
//                 onClick={() => publishChanges()}
//               >
//                 {savingOrg ? "Publishing…" : "Publish all"}
//               </button>
//             </div>
//           </div>
//         </div>

//         <div className="bm-tiles" aria-label="Organization budget summary">
//           <div className="bm-tile">
//             <small>Org budget base</small>
//             <b>{money(orgBase)}</b>
//           </div>
//           <div className="bm-tile">
//             <small>Original budget</small>
//             <b>{orgApplied ? money(originalOrgBudget) : "—"}</b>
//           </div>
//           <div className="bm-tile bm-tile-hl">
//             <small>Updated budget</small>
//             <b>{orgApplied ? money(displayedOrgUpdated) : "—"}</b>
//             {orgApplied
//               ? deltaNode(originalOrgBudget, displayedOrgUpdated)
//               : null}
//             {orgApplied &&
//             orgPending &&
//             Math.round(previewOrgBudget) !== Math.round(displayedOrgUpdated) ? (
//               <em className="bm-mut">
//                 After pending: {money(previewOrgBudget)}
//               </em>
//             ) : null}
//           </div>
//           <div className="bm-tile">
//             <small>Allotted to Tech-EDs</small>
//             <b>
//               {orgApplied && displayedOrgUpdated > 0
//                 ? pct2((appliedTotal / displayedOrgUpdated) * 100)
//                 : "—"}
//             </b>
//             {orgApplied ? (
//               <em className="bm-mut">
//                 {money(appliedTotal)} of {money(displayedOrgUpdated)}
//                 {Math.round(previewTotal) !== Math.round(appliedTotal) &&
//                 previewOrgBudget > 0
//                   ? " · After pending: " +
//                     pct2((previewTotal / previewOrgBudget) * 100)
//                   : ""}
//                 {availableAfterAllocation < -0.5
//                   ? " · over by " + money(-availableAfterAllocation)
//                   : ""}
//               </em>
//             ) : null}
//           </div>
//           <div className="bm-tile">
//             <small>Budget utilised</small>
//             <b>
//               {orgApplied && displayedOrgUpdated > 0
//                 ? pct2((displayedUtilized / displayedOrgUpdated) * 100)
//                 : "—"}
//             </b>
//             {orgApplied && displayedOrgUpdated > 0 ? (
//               <em className="bm-mut">
//                 {money(displayedUtilized)} of {money(displayedOrgUpdated)}
//               </em>
//             ) : null}
//           </div>
//           <div className="bm-tile">
//             <small>Team count</small>
//             <b>
//               {orgApplied ? (
//                 <>
//                   {orgOriginalCount} → {orgCurrentCount}
//                 </>
//               ) : (
//                 "—"
//               )}
//             </b>
//           </div>
//         </div>

//         <span className="bm-chip">Tech-EDs</span>

//         <div className="bm-tw">
//           <table className="bm-table">
//             <thead>
//               <tr>
//                 {HR_COLS.map(([h, right, menu], i) => (
//                   <th
//                     key={h}
//                     className={
//                       (right ? "bm-n" : "") + (gridFilters[i] ? " bm-filt" : "")
//                     }
//                   >
//                     {h}
//                     {menu ? (
//                       <button
//                         type="button"
//                         className="bm-dd"
//                         aria-label={h + " column menu"}
//                         onClick={(e) => openColMenu(e, i)}
//                       >
//                         {gridSort && gridSort.c === i
//                           ? gridSort.d > 0
//                             ? "↑"
//                             : "↓"
//                           : "▾"}
//                       </button>
//                     ) : null}
//                   </th>
//                 ))}
//               </tr>
//             </thead>
//             <tbody>
//               {orgApplied && rows.length ? (
//                 visibleRows.map((r, rowIdx) => {
//                   const p = previewPct(r);
//                   const changing = Number(p) !== r.pct;
//                   const hasPending = Object.prototype.hasOwnProperty.call(
//                     pending,
//                     r.name,
//                   );
//                   const hasStaged =
//                     Object.prototype.hasOwnProperty.call(staged, r.name) &&
//                     Number(staged[r.name]) !== Number(r.pct);
//                   const open = !!history[r.name];
//                   const rowAudit = auditState.techEd.filter(
//                     (a) => a.owner === r.name,
//                   );
//                   const sourceOverride =
//                     overrides[r.name] ||
//                     (hasPending && Number(p) !== amount(orgPct));
//                   const tag = hasStaged
//                     ? r.pctSet
//                       ? "Change applied · not published (live " +
//                         Number(r.pct).toFixed(2) +
//                         ")"
//                       : "Applied · not published"
//                     : !r.pctSet
//                       ? "No % yet"
//                       : "";
//                   return (
//                     <FragmentRow key={r.name}>
//                       <tr
//                         className={
//                           "bm-data " +
//                           (rowIdx % 2 ? "bm-be" : "bm-bo") +
//                           (hasPending ? " bm-edrow" : "")
//                         }
//                       >
//                         <td className="bm-rl" style={wrapStyle(0)}>
//                           {r.name}
//                           {tag ? (
//                             <>
//                               {" "}
//                               <span className="bm-tag">{tag}</span>
//                             </>
//                           ) : null}
//                         </td>
//                         <td className="bm-n" style={wrapStyle(1)}>
//                           {money(r.base)}
//                         </td>
//                         <td className="bm-in">
//                           <div className="bm-pin-cell">
//                             <input
//                               className={"bm-pin" + (hasPending ? " ed" : "")}
//                               type="number"
//                               min="0"
//                               max="100"
//                               step="0.1"
//                               placeholder="Enter %"
//                               value={p}
//                               disabled={!canConfig}
//                               onFocus={selectOnFocus}
//                               title={
//                                 changing
//                                   ? Number(r.pct).toFixed(2) +
//                                     " → " +
//                                     Number(p).toFixed(2) +
//                                     " (not applied yet)"
//                                   : undefined
//                               }
//                               onChange={(e) =>
//                                 setRowPct(r.name, e.target.value)
//                               }
//                               aria-label={"Percentage for " + r.name}
//                             />
//                           </div>
//                           {sourceOverride ? (
//                             <div className="bm-source">
//                               <span className="bm-source-override">
//                                 Override
//                               </span>
//                               <button
//                                 type="button"
//                                 className="bm-text-action"
//                                 onClick={() => resetRow(r.name)}
//                               >
//                                 Reset to org %
//                               </button>
//                             </div>
//                           ) : null}
//                         </td>
//                         <td className="bm-n bm-calc" style={wrapStyle(3)}>
//                           {money(previewBudget(r))}
//                         </td>
//                         <td className="bm-n" style={wrapStyle(4)}>
//                           {money(rowOriginal(r))}
//                         </td>
//                         <td className="bm-n" style={wrapStyle(5)}>
//                           {money(r.updated)}
//                         </td>
//                         <td className="bm-n" style={wrapStyle(6)}>
//                           {r.team0}
//                         </td>
//                         <td className="bm-n" style={wrapStyle(7)}>
//                           {r.team}
//                         </td>
//                         <td>
//                           <input
//                             type="text"
//                             className="bm-txt bm-reason"
//                             placeholder="Reason (optional)"
//                             value={
//                               rowReasons[r.name] ?? stagedReasons[r.name] ?? ""
//                             }
//                             disabled={!canConfig || (!hasPending && !hasStaged)}
//                             readOnly={!hasPending && hasStaged}
//                             onChange={(e) =>
//                               setRowReasons((x) => ({
//                                 ...x,
//                                 [r.name]: e.target.value,
//                               }))
//                             }
//                             aria-label={"Reason for " + r.name}
//                           />
//                         </td>
//                         <td className="bm-ract">
//                           <button
//                             type="button"
//                             className="bm-hbtn bm-hbtn-apply"
//                             disabled={!canConfig || !hasPending || savingOrg}
//                             onClick={() => apply(r.name)}
//                           >
//                             Apply
//                           </button>{" "}
//                           <button
//                             type="button"
//                             className="bm-hbtn bm-hbtn-pub"
//                             disabled={
//                               !canConfig ||
//                               !hasStaged ||
//                               hasPending ||
//                               savingOrg
//                             }
//                             onClick={() => publishChanges(r.name)}
//                           >
//                             Publish
//                           </button>
//                         </td>
//                         <td>
//                           {canAudit ? (
//                             <button
//                               type="button"
//                               className="bm-hbtn"
//                               aria-expanded={open}
//                               onClick={() =>
//                                 setHistory((x) => ({
//                                   ...x,
//                                   [r.name]: !x[r.name],
//                                 }))
//                               }
//                             >
//                               History {open ? "▴" : "▾"}
//                             </button>
//                           ) : (
//                             <span className="bm-mut">—</span>
//                           )}
//                         </td>
//                       </tr>
//                       {open && canAudit ? (
//                         <tr className="bm-sub">
//                           <td colSpan={HR_COLS.length}>
//                             <div className="bm-hist">
//                               <AuditTable rows={rowAudit} />
//                             </div>
//                           </td>
//                         </tr>
//                       ) : null}
//                     </FragmentRow>
//                   );
//                 })
//               ) : (
//                 <tr>
//                   <td colSpan={HR_COLS.length} className="bm-empty">
//                     {!orgApplied
//                       ? "Press Apply org % to load the Tech-ED list from the Appraisal Sheet."
//                       : budgetLoading
//                         ? "Loading Tech-ED budget rows…"
//                         : "No Tech-ED assignments were found for this appraisal cycle."}
//                   </td>
//                 </tr>
//               )}
//               {orgApplied && rows.length ? (
//                 <tr className="bm-tot">
//                   <td>Total</td>
//                   <td className="bm-n">{money(visibleTotal.base)}</td>
//                   <td></td>
//                   <td className="bm-n">{money(visibleTotal.budget)}</td>
//                   <td className="bm-n">{money(visibleTotal.original)}</td>
//                   <td className="bm-n">{money(visibleTotal.updated)}</td>
//                   <td className="bm-n">{visibleTotal.team0}</td>
//                   <td className="bm-n">{visibleTotal.team}</td>
//                   <td></td>
//                   <td></td>
//                   <td></td>
//                 </tr>
//               ) : null}
//             </tbody>
//           </table>
//         </div>

//         {colMenu ? (
//           <ColumnMenu
//             key={colMenu.c}
//             rect={colMenu.rect}
//             values={colMenu.values}
//             filter={gridFilters[colMenu.c]}
//             wrap={gridWrap[colMenu.c] !== false}
//             onSort={(d) => {
//               setGridSort({ c: colMenu.c, d });
//               setColMenu(null);
//             }}
//             onWrap={(on) => setGridWrap((w) => ({ ...w, [colMenu.c]: on }))}
//             onApply={(f) => {
//               setGridFilters((cur) => {
//                 const next = { ...cur };
//                 if (f) next[colMenu.c] = f;
//                 else delete next[colMenu.c];
//                 return next;
//               });
//               setColMenu(null);
//             }}
//             onClear={() => {
//               setGridFilters((cur) => {
//                 const next = { ...cur };
//                 delete next[colMenu.c];
//                 return next;
//               });
//               setColMenu(null);
//             }}
//           />
//         ) : null}

//         <div className="bm-foot">
//           {!orgApplied
//             ? "Apply org % first to load the Tech-ED list"
//             : stripMessage +
//               (stagedCount
//                 ? " · " + stagedCount + " applied, not published"
//                 : "") +
//               (notPublishedCount
//                 ? " · " +
//                   notPublishedCount +
//                   " Tech-ED" +
//                   (notPublishedCount > 1 ? "s" : "") +
//                   " not published"
//                 : "")}
//         </div>
//       </div>
//     </div>
//   );
// }

// /* tbody can hold several <tr> per item; a fragment keeps the table valid. */
// function FragmentRow({ children }) {
//   return <>{children}</>;
// }

// function HRAuditTrail() {
//   const {
//     techEdOwners = [],
//     employeeRows = [],
//     activeBudgetCycleId = "",
//   } = useBudget();
//   // The Tech-Ed filter must come from the budget roster. The old screen
//   // referenced an undefined local variable named "rows" and crashed on mount.
//   const rows = useMemo(() => {
//     const seen = new Set();
//     return techEdOwners
//       .map((item) => {
//         const value = ownerName(
//           item.assignment || item.name || item.employee_id || item.row_id,
//           employeeRows,
//         );
//         return { name: value };
//       })
//       .filter((item) => {
//         const key = normalizeOwnerKey(item.name);
//         if (!key || seen.has(key)) return false;
//         seen.add(key);
//         return true;
//       })
//       .sort((a, b) => a.name.localeCompare(b.name));
//   }, [techEdOwners, employeeRows]);
//   const [orgDates, setOrgDates] = useState({ from: "", to: "" });
//   const [tedDates, setTedDates] = useState({ from: "", to: "" });
//   const [filter, setFilter] = useState("all");
//   const [auditState, setAuditState] = useState(() => readBudgetAudit());

//   useEffect(() => {
//     const refreshAudit = () => setAuditState(readBudgetAudit());
//     refreshAudit();
//     if (typeof window !== "undefined") {
//       window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
//       window.addEventListener("storage", refreshAudit);
//     }
//     return () => {
//       if (typeof window !== "undefined") {
//         window.removeEventListener(
//           "appraisal:budget-audit-updated",
//           refreshAudit,
//         );
//         window.removeEventListener("storage", refreshAudit);
//       }
//     };
//   }, []);

//   // Local audit entries are retained for historical reference but the current
//   // screen only shows entries belonging to the Active appraisal cycle.
//   const orgRows = auditState.org.filter(
//     (r) =>
//       Boolean(activeBudgetCycleId) &&
//       String(r.cycleId || "") === String(activeBudgetCycleId) &&
//       (!orgDates.from || r.date >= orgDates.from) &&
//       (!orgDates.to || r.date <= orgDates.to),
//   );
//   const tedRows = auditState.techEd.filter(
//     (r) =>
//       Boolean(activeBudgetCycleId) &&
//       String(r.cycleId || "") === String(activeBudgetCycleId) &&
//       (!tedDates.from || r.date >= tedDates.from) &&
//       (!tedDates.to || r.date <= tedDates.to) &&
//       (filter === "all" || r.owner === filter),
//   );

//   return (
//     <div className="flex flex-col gap-2">
//       <div className="px-1 text-right text-[11px] text-slate-600">
//         Audit lines can't be edited or deleted
//       </div>
//       <section
//         className="overflow-hidden rounded-[10px] border bg-white"
//         style={{ borderColor: BORDER }}
//       >
//         <div
//           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
//           style={{ background: NAVY }}
//         >
//           Org % — Audit Trail
//         </div>
//         <div className="p-3.5">
//           <AuditTable
//             rows={orgRows}
//             dateFilter={orgDates}
//             onDateFilter={setOrgDates}
//             showOwner={false}
//             budgetLabel="Org Budget"
//           />
//         </div>
//       </section>
//       <section
//         className="overflow-hidden rounded-[10px] border bg-white"
//         style={{ borderColor: BORDER }}
//       >
//         <div
//           className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
//           style={{ background: NAVY }}
//         >
//           Tech-ED % — Audit Trail
//         </div>
//         <div className="flex items-center gap-2 border-b border-[#e1e5eb] px-3.5 py-2 text-[12px]">
//           <label>
//             Tech-ED
//             <select
//               value={filter}
//               onChange={(e) => setFilter(e.target.value)}
//               className="ml-2 h-7 rounded border border-[#cbd3df] px-2"
//             >
//               <option value="all">All</option>
//               {rows.map((r) => (
//                 <option key={r.name} value={r.name}>
//                   {r.name}
//                 </option>
//               ))}
//             </select>
//           </label>
//         </div>
//         <div className="p-3.5">
//           <AuditTable
//             rows={tedRows}
//             dateFilter={tedDates}
//             onDateFilter={setTedDates}
//             ownerLabel="Tech-ED"
//           />
//         </div>
//       </section>
//     </div>
//   );
// }

// /* =====================================================================
//    PAGE SWITCH
//    ===================================================================== */
// export function BudgetMasterPage() {
//   const user = useCatalystUser();
//   const role = String(user?.role || "")
//     .trim()
//     .toLowerCase()
//     .replace(/[^a-z0-9]/g, "");
//   const isHR =
//     role === "hr" || role === "humanresources" || role === "hroperation";
//   const canAudit = useAccess().canAction("viewAudit");
//   const [tab, setTab] = useState("apply");

//   const tabClass = (active) =>
//     "h-11 border-b-2 px-1.5 text-[14px] transition-colors " +
//     (active
//       ? "border-[#102A43] font-extrabold text-[#102A43]"
//       : "border-transparent font-semibold text-[#4B5563] hover:text-[#102A43]");

//   return (
//     <div
//       className="w-full"
//       style={{
//         fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif',
//         fontVariantNumeric: "tabular-nums",
//         color: "#0f1f33",
//       }}
//     >
//       {isHR ? (
//         <>
//           <div
//             role="tablist"
//             className="mb-2.5 flex items-center gap-5 border-b border-[#E5E7EB] bg-white px-5"
//           >
//             <button
//               type="button"
//               role="tab"
//               aria-selected={tab === "apply"}
//               onClick={() => setTab("apply")}
//               className={tabClass(tab === "apply")}
//             >
//               Apply Budget
//             </button>
//             {canAudit && (
//               <button
//                 type="button"
//                 role="tab"
//                 aria-selected={tab === "audit"}
//                 onClick={() => setTab("audit")}
//                 className={tabClass(tab === "audit")}
//               >
//                 Audit Trail
//               </button>
//             )}
//           </div>
//           {tab === "apply" || !canAudit ? <HRApplyBudget /> : <HRAuditTrail />}
//         </>
//       ) : (
//         <TechEdBudgetMasterPage />
//       )}
//     </div>
//   );
// }

// export { TechEdBudgetMasterPage };


import { money as formatMoney } from "@/lib/currency-format";
import { useEffect, useMemo, useRef, useState } from "react";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useAccess, useScreenFields } from "@/lib/access-store";
import { useBudget, techEdOwnerForLogin } from "@/lib/budget-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { TechEdBudgetMasterPage } from "./TechEdBudgetMasterPage";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { matchesCycleLocation } from "@/lib/location-store";
import { useSelectedCycleType } from "@/lib/cycle-type-store";
import { ExceptionalPager, usePagination } from "@/components/exceptional/ExceptionalPagination";
import {
  FilterStatus,
  FilterTh,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "./FilterableTable";

const NAVY = "#102A43";
const TEAL = "#2F6FED";
const BORDER = "#D5DFEB";
const BUDGET_AUDIT_STORAGE_KEY = "excel-appraisal-budget-audit-v1";

function readBudgetAudit() {
  if (typeof window === "undefined") return { org: [], techEd: [] };
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(BUDGET_AUDIT_STORAGE_KEY) || "{}",
    );
    return {
      org: Array.isArray(parsed.org) ? parsed.org : [],
      techEd: Array.isArray(parsed.techEd) ? parsed.techEd : [],
    };
  } catch (_) {
    return { org: [], techEd: [] };
  }
}

function recordBudgetAudit(kind, entries) {
  if (
    typeof window === "undefined" ||
    !Array.isArray(entries) ||
    !entries.length
  )
    return;
  try {
    const current = readBudgetAudit();
    const key = kind === "org" ? "org" : "techEd";
    current[key] = [...entries, ...current[key]].slice(0, 2000);
    window.localStorage.setItem(
      BUDGET_AUDIT_STORAGE_KEY,
      JSON.stringify(current),
    );
    window.dispatchEvent(new CustomEvent("appraisal:budget-audit-updated"));
  } catch (error) {
    // Audit-storage restrictions must not misreport a successfully saved budget as failed.
    console.error("Could not persist local budget audit history:", error);
  }
}

// "Original" budgets are captured the first time a budget is marked and kept
// in this browser, so later % changes only move the Updated figures.
const ORIGINAL_SNAPSHOT_KEY = "excel-appraisal-budget-original-v1";

// Budget Configuration (Annual). Keys match budgetmasterapi.
const PREVIOUS_TOTAL_REWARDS_KEY = "previous_total_rewards";
const BUDGET_BASE_FIELD_OPTIONS = [
  { key: "performance_bonus", label: "Performance Bonus" },
  { key: "hike_amount", label: "Hike Amount" },
  { key: "retention_bonus", label: "Retention Bonus" },
  { key: "target_performance_agreed", label: "Target Performance Agreed" },
  { key: "joining_bonus", label: "Joining Bonus" },
  { key: "rb_to_be_paid", label: "RB to be paid" },
  { key: "pb_to_be_paid", label: "PB to be paid" },
  { key: "current_annual_base_pay", label: "Current Annual Base Pay" },
];
const PREVIOUS_TOTAL_REWARDS_INFO =
  "Previous Total Rewards is the Total CTC with Rewards from each employee's latest cycle, as shown on the Appraisal Sheet: New Base Pay (Current Annual Base Pay + Hike Amount) + Joining Bonus + Performance Bonus + Retention Bonus. Joining Bonus is included in the employee's Previous Total Rewards and the Org Budget Base.";

function readOriginalSnapshots() {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(ORIGINAL_SNAPSHOT_KEY) || "{}",
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeOriginalSnapshots(value) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ORIGINAL_SNAPSHOT_KEY, JSON.stringify(value));
  } catch (_) {
    // Storage may be blocked; the screen still works from server values.
  }
}

/* ---------- helpers ---------- */
// Last good "EMP ID - Name" label per Tech-ED. It lives outside the component so
// it survives leaving this screen and coming back (the component remounts, but
// the app does not reload, so a ref would start empty again).
const OWNER_LABEL_CACHE = new Map();
function normalizeOwnerKey(value) {
  const text = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  // Only treat an ID-looking prefix as an ID. A plain name (including names
  // containing hyphens) must remain a searchable owner value.
  const pair = text.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
  return pair ? pair[1] : text;
}

function canonicalOwnerKey(value, employees = []) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
  const rawId = pair ? pair[1].trim() : "";
  const rawName = pair ? pair[2].trim() : raw;
  const valuesFor = (employee) =>
    [
      employee.row_id,
      employee.ROWID,
      employee.emp_id,
      employee.employee_id,
      employee.name,
      employee.employee_name,
      employee.emp_name,
      employee.email,
      employee.email_id,
    ]
      .filter(Boolean)
      .map(normalizeOwnerKey);
  const matched = employees.find((employee) => {
    const values = valuesFor(employee);
    return (
      values.includes(normalizeOwnerKey(raw)) ||
      (rawId && values.includes(normalizeOwnerKey(rawId))) ||
      (rawName && values.includes(normalizeOwnerKey(rawName)))
    );
  });
  if (matched) {
    const id = String(matched.emp_id || matched.employee_id || "").trim();
    const name = String(
      matched.name || matched.employee_name || matched.emp_name || "",
    ).trim();
    return normalizeOwnerKey(id || name || raw);
  }
  return normalizeOwnerKey(rawId || raw);
}

function ownerName(value, employees = []) {
  const raw = String(value || "").trim();
  if (!raw) return "Unassigned";
  const pair = raw.match(/^([a-z]*\d+)\s*-\s*(.+)$/i);
  const rawId = pair ? pair[1].trim() : "";
  const rawName = pair ? pair[2].trim() : raw;
  const person = employees.find((employee) => {
    const id = String(employee.emp_id || employee.employee_id || "").trim();
    const name = String(
      employee.name || employee.employee_name || employee.emp_name || "",
    ).trim();
    const email = String(employee.email || employee.email_id || "").trim();
    return [id, name, email].some(
      (candidate) =>
        candidate &&
        [
          normalizeOwnerKey(raw),
          normalizeOwnerKey(rawId),
          normalizeOwnerKey(rawName),
        ]
          .filter(Boolean)
          .includes(normalizeOwnerKey(candidate)),
    );
  });
  if (person) {
    const id = String(person.emp_id || person.employee_id || "").trim();
    const name = String(
      person.name || person.employee_name || person.emp_name || "",
    ).trim();
    return id && name ? id + " - " + name : name || id || raw;
  }
  // Not in the roster (for example an employee who has left): keep the ID with
  // the name so the Tech-ED always reads "EMP ID - Name".
  return pair ? pair[1].trim() + " - " + pair[2].trim() : raw;
}

function amount(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(
    String(value)
      .trim()
      .replace(/[₹,\s]/g, "")
      .replace(/^(?:INR|Rs\.?)/i, ""),
  );
  return Number.isFinite(n) ? n : 0;
}

// Amount with Indian grouping (no lakh rounding), e.g. 12,34,567.50
function money(value) {
  return formatMoney(Math.round(amount(value)));
}

// Select the whole value when a % field gets focus (click or Tab).
function selectOnFocus(event) {
  const input = event.currentTarget;
  requestAnimationFrame(() => {
    if (document.activeElement === input) input.select();
  });
}

// Two-decimal percentage for the summary tiles.
function pct2(value) {
  return Number(value || 0).toFixed(2) + "%";
}

// Budget = base x % / 100 (same rule as the Tech ED screens and the budget engine).
function bud(base, pct) {
  return (amount(base) * amount(pct)) / 100;
}

// Original / Updated for one Tech ED row. Updated always follows base x %.
// A stored "calculated" figure is the original snapshot; values saved under
// the older base x (1 + %) rule are larger than the base, so they are ignored.
function deriveRowBudgets(base, pct, pctSet, calculated) {
  const updated = pctSet ? bud(base, pct) : 0;
  const original = snapshotBudget(calculated, base) || updated;
  return { original, updated };
}

// The "original" snapshot is the budget captured the first time a % was applied.
// Snapshots saved under the older base x (1 + %) rule are above the base; taking
// the base off gives the same figure under base x % / 100.
function snapshotBudget(calculated, base) {
  const value = amount(calculated);
  const b = amount(base);
  if (value <= 0) return 0;
  return value > b + 0.5 ? Math.max(value - b, 0) : value;
}

function dateText(value) {
  if (!value) return "—";
  const p = String(value).split("-");
  if (p.length !== 3) return value;
  return (
    p[2] +
    "-" +
    [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ][Number(p[1]) - 1]
  );
}

function Panel({ title, count, open, onToggle, children }) {
  return (
    <section
      className="overflow-hidden rounded-[10px] border bg-white shadow-[0_1px_2px_rgba(18,48,79,.06)]"
      style={{ borderColor: BORDER }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[13.5px] font-semibold tracking-[.15px] text-white"
        style={{ background: NAVY }}
      >
        <span>
          {title}
          {count ? (
            <span className="ml-2 font-normal text-[#d6e4f5]">{count}</span>
          ) : null}
        </span>
        <span className="text-[12px]">{open ? "▾" : "▸"}</span>
      </button>
      {open ? children : null}
    </section>
  );
}

/* Audit table: header alignment matches value alignment (numbers right, text left). */
const AUDIT_COLS = [
  ["Date", false],
  ["Owner", false],
  ["Old %", true],
  ["New %", true],
  ["Budget Before", true],
  ["Budget After", true],
  ["Changed By", false],
  ["Reason", false],
];

/* Date-range filter shown in the Date column header (replaces the old
   From / To bar). Filtering is UI only: it narrows the rows already loaded. */
function DateRangeFilter({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [style, setStyle] = useState({});
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const active = Boolean(value.from || value.to);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (
        panelRef.current?.contains(event.target) ||
        btnRef.current?.contains(event.target)
      )
        return;
      setOpen(false);
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    const close = () => setOpen(false);
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const toggle = () => {
    if (open) return setOpen(false);
    const rect = btnRef.current.getBoundingClientRect();
    const width = 230;
    setStyle({
      position: "fixed",
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
      width,
      zIndex: 999999,
    });
    setDraft(value);
    setOpen(true);
  };

  const apply = () => {
    let { from, to } = draft;
    if (from && to && from > to) [from, to] = [to, from];
    onChange({ from, to });
    setOpen(false);
  };
  const clear = () => {
    onChange({ from: "", to: "" });
    setDraft({ from: "", to: "" });
    setOpen(false);
  };
  const input =
    "mt-1 h-8 w-full rounded border border-[#cbd3df] px-2 text-[12px] font-normal text-[#0f1f33]";

  return (
    <span className="relative inline-flex align-middle">
      <button
        ref={btnRef}
        type="button"
        onClick={toggle}
        title="Filter Date"
        aria-label="Filter Date"
        aria-expanded={open}
        className={
          "ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded " +
          (active
            ? "bg-[#102A43] text-white"
            : "text-[#64748b] hover:bg-[#e8edf3]")
        }
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
        </svg>
      </button>
      {open && (
        <div
          ref={panelRef}
          style={style}
          className="rounded-lg border border-[#d7dce3] bg-white p-3 text-left text-[12px] font-semibold text-[#334155] shadow-xl"
        >
          <label className="block">
            From
            <input
              type="date"
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
              className={input}
            />
          </label>
          <label className="mt-2 block">
            To
            <input
              type="date"
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
              className={input}
            />
          </label>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={apply}
              className="h-7 flex-1 rounded bg-[#102A43] text-[12px] font-semibold text-white"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={clear}
              className="h-7 flex-1 rounded border border-[#cbd3df] text-[12px] font-semibold text-[#334155] hover:bg-[#f1f5f9]"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </span>
  );
}

function AuditTable({
  dateFilter,
  onDateFilter,
  rows,
  showOwner = true,
  ownerLabel = "Owner",
  budgetLabel = "Budget",
  amountMode = false,
}) {
  const cols = AUDIT_COLS.filter(([h]) =>
    (showOwner || h !== "Owner") &&
    (!amountMode || (h !== "Budget Before" && h !== "Budget After")),
  ).map(([h, r]) => [
    h === "Owner"
      ? ownerLabel
      : amountMode && h === "Old %"
        ? "Old Amount"
        : amountMode && h === "New %"
          ? "New Amount"
          : h === "Budget Before"
            ? budgetLabel + " Before"
            : h === "Budget After"
              ? budgetLabel + " After"
              : h,
    r,
  ]);
  const td = "border-b border-[#edf0f4] px-4 py-2 align-middle ";
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[980px] table-fixed border-collapse text-[12px] tabular-nums">
        <colgroup>
          {cols.map(([h]) => (
            <col key={h} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {cols.map(([h, right]) => (
              <th
                key={h}
                className={
                  "border-b border-[#d7dce3] px-4 py-2 text-[11px] font-bold text-[#1e3a5f] " +
                  (right ? "text-right" : "text-left")
                }
              >
                {h}
                {h === "Date" && onDateFilter ? (
                  <DateRangeFilter value={dateFilter} onChange={onDateFilter} />
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((r, i) => (
              <tr key={i}>
                <td className={td + "whitespace-nowrap"}>
                  {dateText(r.date)}
                  {r.time ? " " + r.time : ""}
                </td>
                {showOwner ? (
                  <td className={td + "font-bold"}>{r.owner}</td>
                ) : null}
                <td className={td + "text-right"}>
                  {r.from == null ? "—" : amountMode ? money(r.from) : pct2(r.from)}
                </td>
                <td className={td + "text-right font-bold"}>
                  {amountMode ? money(r.to) : pct2(r.to)}
                </td>
                {!amountMode ? (
                  <>
                    <td className={td + "text-right"}>
                      {r.before == null ? "—" : money(r.before)}
                    </td>
                    <td className={td + "text-right"}>{money(r.after)}</td>
                  </>
                ) : null}
                <td className={td}>{r.by}</td>
                <td className={td}>{r.reason || "—"}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={cols.length} className="px-3 py-4 text-slate-500">
                No changes in this date range.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/* =====================================================================
   HR LOGIN
   ===================================================================== */
// [label, right-aligned, has column menu]
const HR_COLS = [
  ["Tech-ED", false, true],
  ["Budget Base", true, true],
  ["% Applied", false, true],
  ["Original", true, true],
  ["Updated", true, true],
  ["Original Count", true, true],
  ["Current Count", true, true],
  ["Reason", false, false],
  ["Update", false, false],
  ["Last Changed", false, false],
];

// Default pixel widths of the Apply Budget grid (each column resizes on its own).
const HR_W = {
  name: 210,
  base: 120,
  pct: 130,
  original: 120,
  updated: 120,
  origCount: 120,
  curCount: 120,
  reason: 200,
  update: 150,
  last: 130,
};

const BUDGET_MASTER_CSS = `
.bm-root{--ink:#111827;--muted:#6B7280;--navy:#102A43;--link:#1559A6;--line:#E5E7EB;--th-bg:#E6EEF8;--th-line:#C9D8EC;--row-odd:#FBFCFE;--row-even:#F2F5F9;--row-hover:#EAF2FF;--rl-bg:#EEF3FA;--info-bg:#DCEBFF;--info-border:#B9D3F5;--info:#1D4FA8;--main:#2F6FED;--edited:#FFE066;--edited-border:#C9A400;--err:#C0392B;--ok:#15803D;width:100%;padding:12px;background:#D5DFEB;border-radius:14px;color:var(--ink);font-family:"Inter","Segoe UI",Arial,sans-serif;font-size:12.5px;font-variant-numeric:tabular-nums}
.bm-root *{box-sizing:border-box}
.bm-root :where(button,input,select){font:inherit;color:inherit}
.bm-root button:focus-visible,.bm-root input:focus-visible{outline:2px solid #2F6FED;outline-offset:2px}
.bm-root input[type=number]{-moz-appearance:textfield;appearance:textfield}
.bm-root input[type=number]::-webkit-outer-spin-button,.bm-root input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.bm-sheet{display:flex;flex-direction:column;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:14px 16px 0;overflow:hidden}
.bm-mut{color:var(--muted)}.bm-dn{color:var(--err)}.bm-up{color:var(--ok)}

.bm-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;border:1px solid;border-radius:8px;padding:9px 12px;line-height:1.45;font-weight:600}
.bm-alert-warning{border-color:#f2d27a;background:#fff8e1;color:#7a4b00}
.bm-alert-error{border-color:#e7b5ad;background:#fff5f3;color:#7c2d12}
.bm-alert button{border:0;background:none;font-weight:700;cursor:pointer}

.bm-cfg{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
.bm-cfg-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px}
.bm-cfg-opt{display:inline-flex;align-items:center;gap:6px;font-weight:700;color:var(--navy);cursor:pointer}
.bm-cfg-opt input{margin:0;accent-color:var(--main)}
.bm-cfg-opt input:disabled+span{color:#9CA3AF}
.bm-cfg-fields{display:flex;flex-wrap:wrap;gap:6px 16px;margin:8px 0 0 22px}
.bm-cfg-fields label{display:inline-flex;align-items:center;gap:5px;cursor:pointer}
.bm-cfg-fields input{margin:0;accent-color:var(--main)}
.bm-cfg-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}
.bm-cfg-note{color:var(--muted);font-size:11.5px}
.bm-cfg-note.warn{color:#7a4b00;font-weight:700}
.bm-modal{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(16,42,67,.45)}
.bm-modal-box{width:min(460px,100%);border-radius:12px;background:#fff;box-shadow:0 18px 48px rgba(16,42,67,.28);padding:18px 20px 16px}
.bm-modal-box h3{margin:0 0 8px;color:var(--navy);font-size:15px;font-weight:800}
.bm-modal-box p{margin:0 0 6px;color:var(--ink);font-size:13px;line-height:1.5}
.bm-modal-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.bm-btn.bm-btn-danger{background:var(--err);border-color:var(--err);color:#fff;font-weight:800}
.bm-btn.bm-btn-danger:hover:not(:disabled){background:#a93226}
.bm-info-btn{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid var(--info-border);border-radius:50%;background:var(--info-bg);color:var(--info);font-size:11px;font-weight:800;line-height:1;cursor:pointer;padding:0}
.bm-info-pop{margin:8px 0 0 22px;max-width:640px;border:1px solid var(--info-border);border-radius:8px;background:#F4F8FF;color:var(--info);padding:8px 10px;line-height:1.5}
.bm-pans{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.bm-pan{min-width:0;border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
.bm-pan-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:8px;font-size:12.5px}
.bm-pan-head b{color:var(--navy);font-size:13px}
.bm-pan-row{display:flex;align-items:flex-end;gap:10px}
.bm-pan-row label{display:block}
.bm-pan-row label.bm-grow{flex:1;min-width:0}
.bm-pan-row small{display:block;margin-bottom:3px;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
.bm-hint{flex:1 1 auto;min-width:0;padding-bottom:9px;color:var(--muted);font-size:11.5px}

.bm-pin{width:84px;border:1px solid #9CA3AF;border-radius:5px;padding:5px 8px;background:#fff;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.bm-pin:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
.bm-pin-big{height:34px;width:84px;font-size:16px;font-weight:800;color:var(--navy)}
.bm-pin::placeholder{color:#9CA3AF;font-weight:600}
.bm-pin.ed{background:var(--edited);border-color:var(--edited-border)}
.bm-txt{width:100%;min-width:0;height:34px;border:1px solid #D1D5DB;border-radius:6px;padding:6px 10px;background:#fff}
.bm-txt:disabled{background:#F3F4F6;color:#9CA3AF;cursor:not-allowed}
.bm-txt::placeholder{color:#9CA3AF}

.bm-btn{display:inline-flex;align-items:center;justify-content:center;height:34px;border:1px solid #D1D5DB;background:#fff;border-radius:6px;padding:6px 12px;font-weight:700;white-space:nowrap;cursor:pointer}
.bm-btn:hover:not(:disabled){background:#F9FAFB}
.bm-btn:disabled{opacity:.45;cursor:not-allowed}
.bm-btn-main{background:var(--main);border-color:var(--main);color:#fff;font-weight:800;text-transform:capitalize;letter-spacing:.03em}
.bm-btn-main:hover:not(:disabled){background:#2560d4}

.bm-tiles{display:flex;gap:8px;flex-wrap:wrap}
.bm-tile{flex:1;min-width:110px;border:1px solid var(--line);border-radius:10px;padding:7px 10px;background:#fff}
.bm-tile small{display:block;color:var(--muted);font-size:10.5px;font-weight:800;letter-spacing:.05em;text-transform:capitalize}
.bm-tile b{display:block;margin-top:2px;color:var(--navy);font-size:15px;font-weight:800;font-variant-numeric:tabular-nums}
.bm-tile em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;font-weight:700}
.bm-tile-hl{background:var(--info-bg);border-color:var(--info-border)}

.bm-chip{align-self:flex-start;display:inline-block;background:var(--th-bg);color:var(--navy);border:1px solid var(--th-line);border-radius:5px;padding:3px 9px;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:capitalize}

.bm-tw{border:1px solid var(--th-line);border-radius:8px;overflow:auto;max-height:68vh}
.bm-table{width:100%;border-collapse:collapse}
.bm-table th{position:sticky;top:0;z-index:4;background:var(--th-bg);color:var(--navy);font-size:10.5px;font-weight:700;text-align:left;padding:9px 11px;border-bottom:1px solid var(--th-line);vertical-align:top;line-height:1.25;white-space:normal}
.bm-table td{padding:8px 11px;border-bottom:1px solid #F0F1F3;white-space:normal;overflow-wrap:anywhere;overflow:hidden;vertical-align:top;font-variant-numeric:tabular-nums}
.bm-table .bm-n{text-align:right}
.bm-table tbody tr.bm-bo td{background:var(--row-odd)}
.bm-table tbody tr.bm-be td{background:var(--row-even)}
/* frozen first column, sticky header and Total row */
.bm-table th:first-child{left:0;z-index:6}
.bm-table tbody tr:not(.bm-sub):not(.bm-tot) td:first-child{position:sticky;left:0;z-index:2;box-shadow:inset -1px 0 0 var(--th-line)}
.bm-table tr.bm-tot td{position:sticky;bottom:0;z-index:3}
.bm-table tr.bm-tot td:first-child{left:0;z-index:5}
.bm-dd{display:inline-block;margin-left:4px;border:1px solid var(--th-line);background:#fff;border-radius:4px;font-size:9px;line-height:14px;min-width:16px;height:16px;padding:0;text-align:center;color:var(--navy);cursor:pointer;vertical-align:middle}
.bm-table th.bm-filt .bm-dd::before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#FFE066;border:1px solid #C9A400;margin-right:2px;vertical-align:middle}
.bm-gmenu{position:fixed;z-index:60;width:240px;background:#fff;border:1px solid var(--line);border-radius:10px;box-shadow:0 8px 24px rgba(16,42,67,.18);padding:8px;font-size:11.5px;font-weight:600;max-height:70vh;overflow:auto}
.bm-gmenu .bm-gi{display:block;width:100%;text-align:left;background:none;border:0;padding:5px 6px;border-radius:5px;cursor:pointer;font-weight:600}
.bm-gmenu .bm-gi:hover{background:var(--row-hover)}
.bm-gmenu .bm-gi-check{display:flex;gap:6px;align-items:center}
.bm-gmenu hr{border:0;border-top:1px solid var(--line);margin:6px 0}
.bm-gmenu .bm-gl{color:var(--muted);font-size:10.5px;font-weight:800;text-transform:capitalize;letter-spacing:.05em;margin:2px 0 4px}
.bm-gmenu select,.bm-gmenu input[type=text]{width:100%;border:1px solid #D1D5DB;border-radius:5px;padding:4px 6px;font-size:11.5px;margin-bottom:4px;background:#fff}
.bm-gmenu .bm-gck{max-height:150px;overflow:auto;margin-top:2px}
.bm-gmenu .bm-gck label{display:flex;gap:6px;align-items:center;padding:2px 4px}
.bm-gmenu .bm-gb{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
.bm-btn-pri{background:var(--navy);border-color:var(--navy);color:#fff}
.bm-btn-pri:hover:not(:disabled){background:#17385a}
.bm-table tbody tr.bm-data:hover td{background:var(--row-hover)}
.bm-table td.bm-rl{background:var(--rl-bg)!important;color:var(--navy);font-weight:700;border-right:1px solid var(--th-line)}
.bm-table td.bm-in{background:#FFF9DC!important}
.bm-table tr.bm-edrow td.bm-rl{box-shadow:inset 4px 0 0 var(--edited-border)}
.bm-table tr.bm-sub>td{background:#fff!important;padding:0}
.bm-table tr.bm-tot td{background:var(--th-bg)!important;color:var(--navy);font-weight:800;border-top:1px solid var(--th-line)}
.bm-table td.bm-calc{font-weight:800;color:var(--info)}
.bm-tag{color:var(--muted);font-weight:500}
.bm-empty{padding:16px!important;color:var(--muted);text-align:left}
.bm-pin-cell{display:flex;align-items:center}
.bm-table .bm-pin{width:100%;max-width:84px;min-width:44px}
.bm-table .bm-pin.bad{border-color:var(--err);outline:1px solid var(--err)}
.bm-reason{width:100%;min-width:0;height:28px;font-size:12px}
.bm-ract{white-space:nowrap;overflow:hidden}
.bm-hbtn{border:1px solid #D1D5DB;border-radius:12px;padding:2px 9px;font-size:11px;color:#4B5563;background:#fff;cursor:pointer}
.bm-hbtn:disabled{opacity:.4;cursor:default}
.bm-hbtn-apply:not(:disabled){background:var(--main);color:#fff;border-color:var(--main);font-weight:700}
.bm-hbtn-apply:hover:not(:disabled){background:#2560d4}
.bm-hbtn-pub:not(:disabled){background:var(--navy);color:#fff;border-color:var(--navy)}
.bm-source{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:4px}
.bm-source-override{display:inline-flex;align-items:center;border-radius:5px;padding:2px 8px;font-size:11px;font-weight:700;background:#FEF6E7;color:#B7791F}
.bm-text-action{border:0;background:none;color:var(--link);font-size:11px;font-weight:600;cursor:pointer;padding:0 0 0 2px}
.bm-hist{padding:10px 14px;background:#fff}
.bm-root .bm-hist .w-full{min-width:900px}

.bm-foot{margin:0 -16px;padding:12px 16px;border-top:1px solid var(--info-border);background:var(--info-bg);color:var(--info);font-weight:700}

@media(max-width:1050px){.bm-pans{grid-template-columns:1fr}}
@media(max-width:760px){.bm-root{padding:8px}.bm-sheet{padding:12px 12px 0}.bm-foot{margin:0 -12px}.bm-pan-row{flex-wrap:wrap}}

${filterTableCss(".bm-root", ".bm-table")}
.bm-root .bm-table th.ft-th{position:sticky;top:0}
.bm-root .bm-table th.ft-th:first-child{left:0}
.bm-root .bm-table th.bm-n .ft-label{text-align:right}
.bm-root .bm-table th.bm-n .ft-head{justify-content:flex-end}
.bm-root .bm-tw .ft-status{margin:0}
`;

function deltaNode(from, to) {
  const d = to - from;
  if (Math.round(d) === 0) return <em className="bm-mut">no change</em>;
  const down = d < 0;
  return (
    <em className={down ? "bm-dn" : "bm-up"}>
      {down ? "▼" : "▲"} {money(Math.abs(d))} (
      {((Math.abs(d) / (from || 1)) * 100).toFixed(2)}%)
    </em>
  );
}

/* ---------- Excel-style column menu (sort, wrap, condition, value list) ---------- */
const MENU_OPS = [
  ["contains", "contains"],
  ["equals", "equals"],
  ["not", "does not equal"],
  ["gt", "is greater than"],
  ["lt", "is less than"],
];

function cellNumber(value) {
  const t = String(value).replace(/[,\s%]/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
}

function compareCells(x, y) {
  const nx = cellNumber(x);
  const ny = cellNumber(y);
  return !Number.isNaN(nx) && !Number.isNaN(ny)
    ? nx - ny
    : String(x).localeCompare(String(y));
}

function passesColumnFilter(filter, value) {
  if (filter.vals && !filter.vals.includes(value)) return false;
  if (filter.op && filter.val !== "") {
    const a = cellNumber(value);
    const b = cellNumber(filter.val);
    const L = value.toLowerCase();
    const R = filter.val.toLowerCase();
    if (filter.op === "contains" && !L.includes(R)) return false;
    if (filter.op === "equals" && L !== R && a !== b) return false;
    if (filter.op === "not" && (L === R || a === b)) return false;
    if (filter.op === "gt" && !(a > b)) return false;
    if (filter.op === "lt" && !(a < b)) return false;
  }
  return true;
}

function ColumnMenu({
  rect,
  values,
  filter,
  wrap,
  onSort,
  onWrap,
  onApply,
  onClear,
}) {
  const [op, setOp] = useState(filter?.op || "");
  const [val, setVal] = useState(filter?.val || "");
  const [search, setSearch] = useState("");
  const [checked, setChecked] = useState(() => new Set(filter?.vals || values));
  const shown = values.filter((v) =>
    v.toLowerCase().includes(search.toLowerCase()),
  );
  const allOn = shown.length > 0 && shown.every((v) => checked.has(v));
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - 256));
  const top = Math.min(rect.bottom + 4, window.innerHeight - 120);

  function toggleAll(on) {
    setChecked((prev) => {
      const next = new Set(prev);
      shown.forEach((v) => (on ? next.add(v) : next.delete(v)));
      return next;
    });
  }

  function apply() {
    const on = values.filter((v) => checked.has(v));
    const next = {};
    if (on.length < values.length) next.vals = on;
    if (op && val.trim() !== "") {
      next.op = op;
      next.val = val.trim();
    }
    onApply(next.vals || next.op ? next : null);
  }

  return (
    <div className="bm-gmenu" data-bm-menu style={{ left, top }}>
      <button className="bm-gi" type="button" onClick={() => onSort(1)}>
        Sort ↑
      </button>
      <button className="bm-gi" type="button" onClick={() => onSort(-1)}>
        Sort ↓
      </button>
      <label className="bm-gi bm-gi-check">
        <input
          type="checkbox"
          checked={wrap}
          onChange={(e) => onWrap(e.target.checked)}
        />{" "}
        Wrap text in this column
      </label>
      <hr />
      <div className="bm-gl">Condition</div>
      <select value={op} onChange={(e) => setOp(e.target.value)}>
        <option value="">No condition</option>
        {MENU_OPS.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
      <input
        type="text"
        placeholder="Value"
        value={val}
        onChange={(e) => setVal(e.target.value)}
      />
      <hr />
      <input
        type="text"
        placeholder="Search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="bm-gck">
        <label>
          <input
            type="checkbox"
            checked={allOn}
            onChange={(e) => toggleAll(e.target.checked)}
          />{" "}
          Select all
        </label>
        {shown.map((v) => (
          <label key={v}>
            <input
              type="checkbox"
              checked={checked.has(v)}
              onChange={(e) =>
                setChecked((prev) => {
                  const next = new Set(prev);
                  if (e.target.checked) next.add(v);
                  else next.delete(v);
                  return next;
                })
              }
            />{" "}
            {v === "" ? "(blank)" : v}
          </label>
        ))}
      </div>
      <div className="bm-gb">
        <button className="bm-btn" type="button" onClick={onClear}>
          Clear
        </button>
        <button className="bm-btn bm-btn-pri" type="button" onClick={apply}>
          Apply
        </button>
      </div>
    </div>
  );
}

function HRApplyBudget() {
  const {
    budgetMasterRows = [],
    budgetDistributionRows = [],
    employeeRows = [],
    locationEmployeeRows = [],
    techEdOwners = [],
    currentUser = {},
    updateBudget,
    reload: reloadBudget,
    loading: budgetLoading,
    error: budgetError = "",
    budgetWarning = "",
    selectedLocation = "All",
    activeBudgetCycleId = "",
  } = useBudget();
  // Dashboard is the source of truth for live Active + Eligible appraisal rows.
  const { rows: dashboardRows = [], readOnlyCycle = false } = useAppraisal();
  // Access rules (permissive when accessapi is unavailable).
  const access = useAccess();
  // Fields tab (Access screen) limits for this screen. Tech-ED (the row name) always stays on.
  const fieldAccess = useScreenFields("budgetMaster");
  const pctHidden = fieldAccess.hidden("Budget %");
  const reasonHidden = fieldAccess.hidden("Reason for Change");
  const updatedHidden = fieldAccess.hidden("Updated");
  const teamHidden = fieldAccess.hidden("Team Size");
  const budgetRole = String(currentUser.role || access.role || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const isLocationHrBudgetUser =
    budgetRole === "locationhr" || access.role === "locationHr";
  const isHRBudgetUser =
    ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(
      budgetRole,
    );
  // Location HR may override budget configuration for its assigned location
  // and selected cycle. The budget API enforces that location/cycle boundary.
  const canConfig =
    (isLocationHrBudgetUser || (isHRBudgetUser || !readOnlyCycle)) &&
    access.canScreen("budgetAllocation", "edit") &&
    (isLocationHrBudgetUser || access.canAction("changeBudgetConfig"));
  // Budget % / Reason for Change can only be typed when the field is Edit (and the action allows it).
  const canEditPct = canConfig && fieldAccess.canEdit("Budget %");
  const canEditReason = canConfig && fieldAccess.canEdit("Reason for Change");
  const canAudit = access.canAction("viewAudit");
  const [rows, setRows] = useState([]);
  // Remembers "EMP001 - Name" labels so a later refresh can never downgrade a
  // Tech-ED to just the employee ID.
  const ownerLabelCache = useRef(OWNER_LABEL_CACHE);
  const [orgPct, setOrgPct] = useState("");
  const [pending, setPending] = useState({});
  const [staged, setStaged] = useState({});
  const [stagedReasons, setStagedReasons] = useState({});
  // UI-only state: org-level reason, per-row reasons and the "% for all" field.
  const [orgReason, setOrgReason] = useState("");
  const [rowReasons, setRowReasons] = useState({});
  const [allPct, setAllPct] = useState("");
  const [error, setError] = useState("");
  const [savingOrg, setSavingOrg] = useState(false);
  // Budget Configuration: which fields make up the Budget Base.
  const [cfgMode, setCfgMode] = useState("");
  const [cfgFields, setCfgFields] = useState([]);
  const [cfgInfoOpen, setCfgInfoOpen] = useState(false);
  const [cfgSaving, setCfgSaving] = useState(false);
  const [cfgNotice, setCfgNotice] = useState("");
  const [cfgConfirmOpen, setCfgConfirmOpen] = useState(false);
  const [origSnap, setOrigSnap] = useState(() => readOriginalSnapshots());
  const [history, setHistory] = useState({});
  const [auditState, setAuditState] = useState(() => readBudgetAudit());
  useEffect(() => {
    const refreshAudit = () => setAuditState(readBudgetAudit());
    refreshAudit();
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
      window.addEventListener("storage", refreshAudit);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(
          "appraisal:budget-audit-updated",
          refreshAudit,
        );
        window.removeEventListener("storage", refreshAudit);
      }
    };
  }, []);
  const [overrides, setOverrides] = useState({});
  const [activeCycle, setActiveCycle] = useState(null);
  const [cycleLoading, setCycleLoading] = useState(true);
  const appraisalCycles = useMemo(
    () =>
      budgetMasterRows
        .map((row) => ({
          id: String(row.appraisal_cycle_id || ""),
          label: String(
            row.appraisal_cycle_name ||
              row.appraisal_cycle_id ||
              "Unknown cycle",
          ),
        }))
        .filter((cycle) => cycle.id),
    [budgetMasterRows],
  );
  const [selectedCycle, setSelectedCycle] = useState(() => String(activeBudgetCycleId || ""));
  const cycleSnapshot = origSnap[selectedCycle] || EMPTY_BUDGET_CYCLE_SNAPSHOT;
  const activeCycleForLocation = (cycles) => {
    const availableCycles = (Array.isArray(cycles) ? cycles : []).filter((cycle) => {
      const status = String(cycle.status ?? cycle.cycle_status ?? "")
        .trim().toLowerCase();
      const archived = [true, 1, "true", "1", "yes"].includes(
        typeof cycle.archived === "string"
          ? cycle.archived.trim().toLowerCase()
          : cycle.archived,
      );
      const hidden = [true, 1, "true", "1", "yes"].includes(
        typeof cycle.hidden === "string"
          ? cycle.hidden.trim().toLowerCase()
          : cycle.hidden,
      );
      return ["active", "closed"].includes(status) && !archived && !hidden;
    });
    const activeCycles = availableCycles.filter((cycle) =>
      String(cycle.status ?? cycle.cycle_status ?? "").trim().toLowerCase() === "active",
    );
    const exactCycle = activeCycles.find((cycle) =>
      String(
        cycle.id ??
          cycle.appraisal_cycle_id ??
          cycle.cycle_id ??
          cycle.ROWID ??
          "",
      ) === String(activeBudgetCycleId || ""),
    );
    const activeForLocation =
      exactCycle ||
      activeCycles.find((cycle) => matchesCycleLocation(cycle, selectedLocation));
    if (activeForLocation) return activeForLocation;
    // Closing a cycle must not hide its Budget Distribution. If no Active
    // cycle exists for this location, HR continues on the latest Closed cycle.
    return availableCycles
      .filter((cycle) =>
        String(cycle.status ?? cycle.cycle_status ?? "").trim().toLowerCase() === "closed" &&
        matchesCycleLocation(cycle, selectedLocation) &&
        budgetMasterRows.some((row) =>
          String(row.appraisal_cycle_id || "") === String(
            cycle.id ?? cycle.appraisal_cycle_id ?? cycle.cycle_id ?? cycle.ROWID ?? "",
          ),
        ),
      )
      .sort((left, right) =>
        String(right.updated_at || right.modified_time || right.created_at || right.ROWID || "")
          .localeCompare(String(left.updated_at || left.modified_time || left.created_at || left.ROWID || "")),
      )[0] || null;
  };
  const selectedMaster =
    budgetMasterRows.find(
      (row) => String(row.appraisal_cycle_id) === String(selectedCycle),
    ) || null;
  const savedCfgMode = String(selectedMaster?.budget_base_mode || "");
  const savedCfgFields = Array.isArray(selectedMaster?.budget_base_field_list)
    ? selectedMaster.budget_base_field_list
    : [];
  const savedCfgKey = savedCfgMode + ":" + savedCfgFields.join(",");
  // Org % and the Tech-ED section stay locked until the base is calculated.
  // An API without this setting (older build, cached snapshot) keeps the
  // screen unlocked, as before.
  const baseConfigured = selectedMaster
    ? Object.prototype.hasOwnProperty.call(
        selectedMaster,
        "budget_base_configured",
      )
      ? Boolean(selectedMaster.budget_base_configured)
      : true
    : false;
  useEffect(() => {
    setCfgMode(savedCfgMode);
    setCfgFields(savedCfgFields);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCycle, savedCfgKey]);


  // Keep the provider's cycle ID for all budget calculations, but resolve
  // its display name from Cycle Master so the card never exposes a raw ID.
  useEffect(() => {
    let mounted = true;
    if (activeBudgetCycleId) {
      const cycleId = String(activeBudgetCycleId);
      const master = budgetMasterRows.find(
        (row) => String(row.appraisal_cycle_id || "") === cycleId,
      );
      const fallbackName = String(
        master?.appraisal_cycle_name || master?.cycle_name || "",
      );

      setActiveCycle({
        id: cycleId,
        appraisal_cycle_id: cycleId,
        name: fallbackName || "Loading cycle name…",
        status: "Active",
      });
      setSelectedCycle(cycleId);
      setCycleLoading(!fallbackName);

      payrollCycleRequest("cycles")
        .then((cycles) => {
          if (!mounted) return;
          const matchingCycle = (Array.isArray(cycles) ? cycles : []).find(
            (cycle) =>
              String(
                cycle.id ??
                  cycle.appraisal_cycle_id ??
                  cycle.cycle_id ??
                  cycle.ROWID ??
                  "",
              ) === cycleId,
          );
          if (!matchingCycle) return;

          const cycleName = String(
            matchingCycle.name ||
              matchingCycle.cycle_name ||
              matchingCycle.appraisal_cycle_name ||
              matchingCycle.label ||
              fallbackName ||
              "Unknown cycle",
          );
          setActiveCycle({
            ...matchingCycle,
            id: cycleId,
            appraisal_cycle_id: cycleId,
            name: cycleName,
          });
        })
        .catch((cycleError) => {
          console.error("Failed to resolve Budget Master cycle name:", cycleError);
          if (mounted && !fallbackName) {
            setActiveCycle((current) =>
              current ? { ...current, name: "Unknown cycle" } : current,
            );
          }
        })
        .finally(() => {
          if (mounted) setCycleLoading(false);
        });

      return () => {
        mounted = false;
      };
    }

    setActiveCycle(null);
    setSelectedCycle("");
    setCycleLoading(true);
    payrollCycleRequest("cycles")
      .then((cycles) => {
        if (!mounted) return;
        const selected = activeCycleForLocation(cycles);
        setActiveCycle(selected);
        setSelectedCycle(String(selected?.id ?? selected?.appraisal_cycle_id ?? selected?.cycle_id ?? selected?.ROWID ?? ""));
      })
      .catch((cycleError) => {
        console.error("Failed to load active appraisal cycle:", cycleError);
        if (mounted) setActiveCycle(null);
      })
      .finally(() => {
        if (mounted) setCycleLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [selectedLocation, activeBudgetCycleId, budgetMasterRows]);

  useEffect(() => {
    const refreshActiveCycle = () => {
      setActiveCycle(null);
      setSelectedCycle("");
      setCycleLoading(true);
      payrollCycleRequest("cycles")
        .then((cycles) => {
          const selected = activeCycleForLocation(cycles);
          setActiveCycle(selected);
          setSelectedCycle(String(selected?.id ?? selected?.appraisal_cycle_id ?? selected?.cycle_id ?? selected?.ROWID ?? ""));
        })
        .catch(() => setActiveCycle(null))
        .finally(() => setCycleLoading(false));
    };
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:cycle-updated", refreshActiveCycle);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(
          "appraisal:cycle-updated",
          refreshActiveCycle,
        );
      }
    };
  }, [selectedLocation, activeBudgetCycleId]);
  useEffect(() => {
    if (!selectedCycle) {
      setRows([]);
      setOrgPct("");
      return;
    }

    const employeeDirectoryByAlias = new Map();
    [...(Array.isArray(employeeRows) ? employeeRows : []), ...(Array.isArray(dashboardRows) ? dashboardRows : [])].forEach((employee) => {
      [
        employee?.row_id,
        employee?.ROWID,
        employee?.emp_id,
        employee?.employee_id,
        employee?.name,
        employee?.employee_name,
        employee?.emp_name,
        employee?.email,
        employee?.email_id,
      ].forEach((alias) => {
        const aliasKey = normalizeOwnerKey(alias);
        if (aliasKey && !employeeDirectoryByAlias.has(aliasKey)) {
          employeeDirectoryByAlias.set(aliasKey, employee);
        }
      });
    });
    const splitOwner = (raw) => {
      const text = String(raw || "").trim();
      const separator = text.indexOf(" - ");
      const rawId = separator > 0 ? text.slice(0, separator).trim() : "";
      const hasIdPrefix = Boolean(rawId && /^[a-z]*[0-9]+$/i.test(rawId));
      return {
        text,
        rawId: hasIdPrefix ? rawId : "",
        rawName: hasIdPrefix ? text.slice(separator + 3).trim() : text,
      };
    };
    const findEmployee = (raw) => {
      const { text, rawId, rawName } = splitOwner(raw);
      if (!text) return null;
      return employeeDirectoryByAlias.get(normalizeOwnerKey(text)) ||
        employeeDirectoryByAlias.get(normalizeOwnerKey(rawId)) ||
        employeeDirectoryByAlias.get(normalizeOwnerKey(rawName)) ||
        null;
    };
    const canonicalOwnerKeyFast = (raw) => {
      const { text, rawId } = splitOwner(raw);
      if (!text) return "";
      const matched = findEmployee(text);
      if (matched) {
        const id = String(matched.emp_id || matched.employee_id || "").trim();
        const name = String(matched.name || matched.employee_name || matched.emp_name || "").trim();
        return normalizeOwnerKey(id || name || text);
      }
      return normalizeOwnerKey(rawId || text);
    };
    const ownerNameFast = (raw) => {
      const { text, rawId, rawName } = splitOwner(raw);
      if (!text) return "Unassigned";
      const matched = findEmployee(text);
      if (matched) {
        const id = String(matched.emp_id || matched.employee_id || "").trim();
        const name = String(matched.name || matched.employee_name || matched.emp_name || "").trim();
        return id && name ? id + " - " + name : name || id || text;
      }
      return rawId ? rawId + " - " + rawName : text;
    };

    const employeeCounts = new Map();
    const employeeBases = new Map();
    const countedEligibleEmployees = new Set();
    const ownerValues = new Map();
    const techOwnerByAlias = new Map();
    // Canonical Tech-Ed identity always comes from the Appraisal_Sheet-derived
    // roster returned by the API. Map the Employee_Master ROWID, employee ID,
    // display label and name to one stable employee-ID key.
    (Array.isArray(techEdOwners) ? techEdOwners : []).forEach((item) => {
      const label = String(item?.assignment || "").trim();
      const id = String(item?.employee_id || "").trim();
      const rowId = String(item?.row_id || item?.ROWID || "").trim();
      const key = normalizeOwnerKey(id || label);
      if (!key) return;
      // Resolve an ID-only Tech-Ed entry back to Employee_Master for display.
      const displayName =
        String(item?.name || "").trim() ||
        ownerNameFast(label || id || rowId);
      const displayLabel =
        label.includes(" - ")
          ? label
          : id && displayName
            ? id + " - " + displayName
            : label || id || displayName || rowId;
      ownerValues.set(key, displayLabel);
      [id, label, rowId, item?.name, displayName]
        .filter(Boolean)
        .forEach((alias) => {
          techOwnerByAlias.set(normalizeOwnerKey(alias), key);
        });
    });
    // Register owners from the active Appraisal Sheet as well. The HR
    // allocation list must not depend on the supplementary directory being
    // complete for every employee in this cycle.
    (Array.isArray(dashboardRows) ? dashboardRows : []).forEach((employee) => {
      const assignment = String(
        employee.appraiserTechED ||
          employee.appraiser_tech_ed_appraisal_sheet ||
          employee.appraiser_tech_ed ||
          employee.appraiser_tech_ed_id ||
          "",
      ).trim();
      if (!assignment) return;
      const key = canonicalOwnerKeyFast(assignment);
      if (!key) return;
      const label = ownerNameFast(assignment) || assignment;
      if (!ownerValues.has(key)) ownerValues.set(key, label);
      [assignment, key, label].forEach((alias) => {
        techOwnerByAlias.set(normalizeOwnerKey(alias), key);
      });
    });
    // Keep the "EMP ID - Name" label. If a refresh only has the bare ID (for
    // example the directory has not loaded yet), recover the name from the
    // employee directory / Appraisal Sheet rows or from the last good label.
    const hasPersonName = (text) => /\S\s-\s\S/.test(String(text || ""));
    const nameById = new Map();
    const idByName = new Map();
    [
      ...(Array.isArray(employeeRows) ? employeeRows : []),
      ...(Array.isArray(dashboardRows) ? dashboardRows : []),
    ].forEach((person) => {
      const pid = String(
        person?.emp_id || person?.employee_id || person?.empId || "",
      ).trim();
      const pname = String(
        person?.name || person?.employee_name || person?.emp_name || "",
      ).trim();
      if (pid && pname) {
        nameById.set(normalizeOwnerKey(pid), pname);
        idByName.set(normalizeOwnerKey(pname), pid);
      }
    });
    const labelCache = ownerLabelCache.current;
    ownerValues.forEach((label, key) => {
      let next = String(label || "").trim();
      // Bare ID -> "ID - Name"
      if (!hasPersonName(next)) {
        const found =
          nameById.get(key) || nameById.get(normalizeOwnerKey(next));
        if (found && next && normalizeOwnerKey(found) !== normalizeOwnerKey(next))
          next = next + " - " + found;
      }
      // Bare name -> "ID - Name"
      if (!hasPersonName(next)) {
        const pid = idByName.get(normalizeOwnerKey(next));
        if (pid && next) next = pid + " - " + next;
      }
      // Still incomplete: use the last good label (found by id or by name).
      if (!hasPersonName(next)) {
        const cached =
          labelCache.get(key) || labelCache.get(normalizeOwnerKey(next));
        if (cached) next = cached;
      }
      if (hasPersonName(next)) {
        const m = next.match(/^(.+?)\s+-\s+(.+)$/);
        [key, normalizeOwnerKey(next), m && normalizeOwnerKey(m[1]), m && normalizeOwnerKey(m[2])]
          .filter(Boolean)
          .forEach((k) => labelCache.set(k, next));
      }
      ownerValues.set(key, next);
    });
    const resolveTechOwnerKey = (raw) => {
      const text = String(raw || "").trim();
      if (!text) return "";
      const pair = text.match(/^([a-z]*\\d+)\\s*-\\s*(.+)$/i);
      const candidates = [text, pair?.[1], pair?.[2]].filter(Boolean);
      for (const candidate of candidates) {
        const resolved = techOwnerByAlias.get(normalizeOwnerKey(candidate));
        if (resolved) return resolved;
      }
      return canonicalOwnerKeyFast(text);
    };
    // Full current-cycle Appraisal Sheet roster for this location. A Tech-ED
    // with no employee here must not appear in Budget Master, even if a stale
    // Budget_Distribution row still exists from another location.
    // dashboardRows are the active, location-filtered Appraisal Sheet rows.
    // Do not require the supplementary budget roster's in_appraisal_sheet flag:
    // older API responses omit it, which hid every Tech-Ed in HR's table.
    const locationTeamCounts = new Map();
    (Array.isArray(dashboardRows) ? dashboardRows : []).forEach((employee) => {
      const assignedTechEd =
        employee.appraiserTechED ||
        employee.appraiser_tech_ed_appraisal_sheet ||
        employee.appraiser_tech_ed ||
        employee.appraiser_tech_ed_id ||
        "";
      const key = resolveTechOwnerKey(assignedTechEd);
      if (key) locationTeamCounts.set(key, (locationTeamCounts.get(key) || 0) + 1);
    });
    // Same rule as DashboardOverview: Active + Eligible rows, grouped by
    // the Appraisal Sheet Tech-Ed assignment.
    const dashboardCurrentCounts = new Map();
    dashboardRows.forEach((employee) => {
      if (
        String(employee.status || "")
          .trim()
          .toLowerCase() !== "active" ||
        String(employee.eligibility || "")
          .trim()
          .toLowerCase() !== "eligible"
      )
        return;
      const key = resolveTechOwnerKey(employee.appraiserTechED || "");
      if (key)
        dashboardCurrentCounts.set(
          key,
          (dashboardCurrentCounts.get(key) || 0) + 1,
        );
    });
    (Array.isArray(employeeRows) ? employeeRows : []).forEach((employee) => {
      const assignedOwner = employee.appraiser_tech_ed_appraisal_sheet || "";
      const key = resolveTechOwnerKey(assignedOwner);
      if (!key) return;
      // Budget headcount follows appraisal eligibility, not the total Employee
      // Master roster. Keep status and eligibility independent when both exist.
      const eligibility = String(
        [
          employee.eligibility,
          employee.eligible_status,
          employee.eligibility_status,
          employee.eligible,
        ].find(
          (value) =>
            value !== null &&
            value !== undefined &&
            String(value).trim() !== "",
        ) ?? "",
      )
        .trim()
        .toLowerCase()
        .replace(/[ _-]+/g, "");
      // Budget headcount includes employees only when BOTH Employee Master
      // conditions are satisfied: Active status and Eligible eligibility.
      const status = String(
        employee.emp_status ??
          employee.status ??
          employee.employee_status ??
          "",
      )
        .trim()
        .toLowerCase();
      const isActive = status === "active";
      const isEligible = ["eligible", "yes", "true", "1"].includes(eligibility);
      const inAppraisalSheet =
        employee.in_appraisal_sheet === true ||
        String(employee.in_appraisal_sheet ?? "")
          .trim()
          .toLowerCase() === "true" ||
        String(employee.in_appraisal_sheet ?? "").trim() === "1";
      const eligible = isActive && isEligible && inAppraisalSheet;

      const employeeId = normalizeOwnerKey(
        employee.emp_id ||
          employee.employee_id ||
          employee.employeeId ||
          employee.employee_id_text ||
          "",
      );
      const employeeCountKey =
        key +
        "::" +
        (employeeId ||
          normalizeOwnerKey(
            employee.row_id || employee.ROWID || employee.id || "",
          ));
      if (eligible && !countedEligibleEmployees.has(employeeCountKey)) {
        employeeCounts.set(key, (employeeCounts.get(key) || 0) + 1);
        countedEligibleEmployees.add(employeeCountKey);
      }

      // Budget Master must use the prior-year expense base calculated by the
      // Budget Master API (previous base pay + previous hike/PB/RB/JB).
      // Do not rebuild it from current annual pay + allocated PB.
      const serverBase = employee.budget_base ?? employee.budgetBase;
      const hasServerBase =
        serverBase !== null &&
        serverBase !== undefined &&
        String(serverBase).trim() !== "";
      const base = hasServerBase
        ? amount(serverBase)
        : amount(
            employee.previous_year_base_pay ??
              employee.previousYearBasePay ??
              employee.last_year_base_pay ??
              employee.lastYearBasePay ??
              employee.previous_annual_base_pay,
          ) +
          amount(
            employee.previous_year_hike_amount ??
              employee.previousYearHikeAmount ??
              employee.previous_hike_amount ??
              employee.last_year_hike_amount,
          ) +
          amount(
            employee.previous_year_performance_bonus ??
              employee.previous_year_pb ??
              employee.previous_pb ??
              employee.pb_to_be_paid ??
              employee.pbToBePaid,
          ) +
          amount(
            employee.previous_year_retention_bonus ??
              employee.previous_year_rb ??
              employee.previous_rb ??
              employee.rb_to_be_paid ??
              employee.rbToBePaid,
          ) +
          amount(
            employee.previous_year_joining_bonus ??
              employee.previous_year_jb ??
              employee.previous_joining_bonus ??
              employee.joining_bonus_previous_year,
          );
      // Only eligible, active employees contribute to fallback team bases.
      if (eligible)
        employeeBases.set(key, (employeeBases.get(key) || 0) + base);
    });

    const nextRows = [];
    const nextRowByKey = new Map();
    const seenOwners = new Set();
    (Array.isArray(budgetDistributionRows) ? budgetDistributionRows : [])
      .filter(
        (row) =>
          Boolean(selectedCycle) &&
          String(row.appraisal_cycle_id) === String(selectedCycle),
      )
      .forEach((row) => {
        const owner = row.appraiser_tech_ed_id || "";
        const key = resolveTechOwnerKey(owner);
        if (!key || !ownerValues.has(key) || !(locationTeamCounts.get(key) > 0)) return;
        // Multiple legacy records may point to the same Tech-Ed using ROWID,
        // employee ID, or label. Keep one display row per canonical roster key.
        if (seenOwners.has(key)) {
          const existing = nextRowByKey.get(key);
          if (existing) {
            existing.pct = amount(row.percentage);
            existing.base =
              row.budget_base !== null &&
              row.budget_base !== undefined &&
              String(row.budget_base).trim() !== ""
                ? amount(row.budget_base)
                : existing.base;
            existing.pctSet =
              row.percentage !== null &&
              row.percentage !== undefined &&
              String(row.percentage).trim() !== "";
            Object.assign(
              existing,
              deriveRowBudgets(
                existing.base,
                existing.pct,
                existing.pctSet,
                amount(row.calculated_budget),
              ),
            );
            const currentCountValue = dashboardCurrentCounts.get(key) || 0;
            const liveCount =
              currentCountValue !== null &&
              currentCountValue !== undefined &&
              String(currentCountValue).trim() !== ""
                ? amount(currentCountValue)
                : employeeCounts.get(key) || 0;
            const originalCountValue = row.original_headcount;
            const savedCount = cycleSnapshot.teCount?.[key];
            const legacyCount = row.headcount;
            const hasApiCount =
              originalCountValue !== null &&
              originalCountValue !== undefined &&
              String(originalCountValue).trim() !== "" &&
              (amount(originalCountValue) > 0 || liveCount === 0);
            const hasLegacyCount =
              legacyCount !== null &&
              legacyCount !== undefined &&
              String(legacyCount).trim() !== "" &&
              Number(legacyCount) > 0;
            const hasLocalCount =
              savedCount !== null &&
              savedCount !== undefined &&
              Number.isFinite(Number(savedCount)) &&
              (Number(savedCount) > 0 || liveCount === 0);
            // If a previous bad frontend snapshot stored today's live count,
            // recover the older baseline from the legacy headcount field.
            const localLooksLikeLive =
              hasLocalCount && Number(savedCount) === liveCount;
            const useLegacyMigration =
              !hasApiCount &&
              hasLegacyCount &&
              (!hasLocalCount || localLooksLikeLive) &&
              Number(legacyCount) !== liveCount;
            // The persisted Budget Master value is authoritative. Browser
            // snapshots are only a fallback for legacy schemas without the
            // dedicated original_headcount field; otherwise stale local values
            // can keep showing 5 after HR has corrected the table to 112.
            existing.team0 = hasApiCount
              ? amount(originalCountValue)
              : useLegacyMigration
                ? amount(legacyCount)
                : hasLocalCount
                  ? amount(savedCount)
                  : existing.originalCountIsSet
                    ? existing.team0
                    : existing.team0 > 0
                      ? existing.team0
                      : 0;
            existing.originalCountIsSet = Boolean(
              existing.originalCountIsSet ||
              hasApiCount ||
              hasLegacyCount ||
              hasLocalCount,
            );
            existing.originalCountNeedsMigration = useLegacyMigration;
            existing.team = liveCount;
            existing.id = row.id || existing.id;
          }
          return;
        }
        const calculated = amount(row.calculated_budget);
        const assignedCount = employeeCounts.get(key) || 0;
        // Current Count always follows the live Appraisal Sheet roster.
        const currentCountValue = dashboardCurrentCounts.get(key) || 0;
        const currentCount =
          currentCountValue !== null &&
          currentCountValue !== undefined &&
          String(currentCountValue).trim() !== ""
            ? amount(currentCountValue)
            : assignedCount;
        const originalCountValue = row.original_headcount;
        const savedCount = cycleSnapshot.teCount?.[key];
        const legacyCount = row.headcount;
        const hasApiCount =
          originalCountValue !== null &&
          originalCountValue !== undefined &&
          String(originalCountValue).trim() !== "" &&
          (amount(originalCountValue) > 0 || currentCount === 0);
        const hasLegacyCount =
          legacyCount !== null &&
          legacyCount !== undefined &&
          String(legacyCount).trim() !== "" &&
          Number(legacyCount) > 0;
        const hasLocalCount =
          savedCount !== null &&
          savedCount !== undefined &&
          Number.isFinite(Number(savedCount)) &&
          (Number(savedCount) > 0 || currentCount === 0);
        const localLooksLikeLive =
          hasLocalCount && Number(savedCount) === currentCount;
        const useLegacyMigration =
          !hasApiCount &&
          hasLegacyCount &&
          (!hasLocalCount || localLooksLikeLive) &&
          Number(legacyCount) !== currentCount;
        const originalCountIsSet =
          hasApiCount || hasLegacyCount || hasLocalCount;
        // Prefer the persisted Budget Master Original Count over browser
        // localStorage snapshots. This lets an HR correction (e.g. 5 -> 112)
        // appear consistently on every device/login instead of being masked by
        // an older local snapshot.
        const originalCount = hasApiCount
          ? amount(originalCountValue)
          : useLegacyMigration
            ? amount(legacyCount)
            : hasLocalCount
              ? amount(savedCount)
              : // Nothing saved anywhere yet: seed from today's count at first allocation.
                row.percentage !== null &&
                  row.percentage !== undefined &&
                  String(row.percentage).trim() !== ""
                ? currentCount
                : 0;
        const storedBase =
          row.budget_base !== null &&
          row.budget_base !== undefined &&
          String(row.budget_base).trim() !== ""
            ? amount(row.budget_base)
            : null;
        const rowPctSet =
          row.percentage !== null &&
          row.percentage !== undefined &&
          String(row.percentage).trim() !== "";
        const rowBase =
          storedBase !== null
            ? storedBase
            : employeeBases.get(key) ||
              (Number(row.percentage)
                ? (calculated * 100) / Number(row.percentage)
                : calculated);
        const nextRow = {
          id: row.id || "tech-ed-" + key,
          canonicalKey: key,
          name: ownerValues.get(key) || ownerNameFast(owner),
          pct: amount(row.percentage),
          pctSet:
            row.percentage !== null &&
            row.percentage !== undefined &&
            String(row.percentage).trim() !== "",
          // budgetmasterapi calculates this base from the cycle's eligible roster;
          // prefer it over the all-employee API roster to avoid inflating Org Base.
          base: rowBase,
          ...deriveRowBudgets(
            rowBase,
            amount(row.percentage),
            rowPctSet,
            calculated,
          ),
          team0: originalCount,
          team: currentCount,
          originalCountIsSet,
          originalCountNeedsMigration: useLegacyMigration,
          lastChanged: "—",
        };
        nextRows.push(nextRow);
        nextRowByKey.set(key, nextRow);
        seenOwners.add(key);
      });

    // Appraisal Sheet is the source of truth for the Tech-ED assignments.
    // Include every assigned Tech-ED even if no Budget_Distribution row exists yet.
    ownerValues.forEach((owner, key) => {
      if (seenOwners.has(key) || !(locationTeamCounts.get(key) > 0)) return;
      const label = owner;
      const nextRow = {
        id: "tech-ed-" + key,
        canonicalKey: key,
        name: label,
        pct: amount(selectedMaster?.budget_percentage),
        pctSet: false,
        base: employeeBases.get(key) || 0,
        original: selectedMaster?.budget_percentage_is_set
          ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
          : 0,
        updated: selectedMaster?.budget_percentage_is_set
          ? bud(employeeBases.get(key) || 0, selectedMaster?.budget_percentage)
          : 0,
        // This is only a provisional row; Original Count must come from the
        // backend's first saved allocation snapshot, not today's live count.
        team0: 0,
        team: dashboardCurrentCounts.get(key) || 0,
        originalCountIsSet: false,
        lastChanged: "—",
      };
      nextRows.push(nextRow);
      nextRowByKey.set(key, nextRow);
      seenOwners.add(key);
    });

    nextRows.sort((a, b) => a.name.localeCompare(b.name));
    setRows(nextRows);
    if (selectedMaster?.budget_percentage_is_set) {
      setOrgPct(String(Number(selectedMaster.budget_percentage)));
    } else {
      setOrgPct("");
    }
  }, [
    budgetDistributionRows,
    employeeRows,
    techEdOwners,
    dashboardRows,
    selectedCycle,
    selectedMaster?.budget_percentage,
    selectedMaster?.budget_percentage_is_set,
    cycleSnapshot,
  ]);

  // budgetmasterapi calculates this cycle's Org Base from the explicit
  // Eligibility_List decisions. Prefer that authoritative total over the full
  // employee roster or a roll-up that could omit eligible employees without a
  // Tech-Ed assignment. Fall back to unique Tech-Ed bases only if absent.
  const orgBaseFromRoster = useMemo(() => {
    const savedBase = selectedMaster?.org_budget_base;
    if (
      savedBase !== null &&
      savedBase !== undefined &&
      String(savedBase).trim() !== ""
    ) {
      return amount(savedBase);
    }
    return rows.reduce((sum, row) => sum + amount(row.base), 0);
  }, [selectedMaster?.org_budget_base, rows]);

  const total = useMemo(
    () =>
      rows.reduce(
        (s, r) => ({
          base: s.base + r.base,
          original: s.original + r.original,
          updated: s.updated + r.updated,
          team0: s.team0 + r.team0,
          team: s.team + r.team,
        }),
        { base: 0, original: 0, updated: 0, team0: 0, team: 0 },
      ),
    [rows],
  );

  // The API handles legacy schemas. Never substitute a live/current count.
  const orgOriginalCountValue = selectedMaster?.original_headcount;
  const orgCurrentCountValue =
    selectedMaster?.current_headcount !== null &&
    selectedMaster?.current_headcount !== undefined &&
    String(selectedMaster.current_headcount).trim() !== ""
      ? selectedMaster.current_headcount
      : total.team;
  const orgRosterCurrentCount = useMemo(() => {
    const ids = new Set();
    (Array.isArray(locationEmployeeRows) ? locationEmployeeRows : []).forEach((employee) => {
      const inSheet =
        employee.in_appraisal_sheet === true ||
        String(employee.in_appraisal_sheet ?? "")
          .trim()
          .toLowerCase() === "true" ||
        String(employee.in_appraisal_sheet ?? "").trim() === "1";
      const status = String(
        employee.emp_status ??
          employee.status ??
          employee.employee_status ??
          "",
      )
        .trim()
        .toLowerCase();
      const eligibility = String(
        [
          employee.eligibility,
          employee.eligible_status,
          employee.eligibility_status,
          employee.eligible,
        ].find(
          (value) =>
            value !== null &&
            value !== undefined &&
            String(value).trim() !== "",
        ) ?? "",
      )
        .trim()
        .toLowerCase()
        .replace(/[ _-]+/g, "");
      if (
        !inSheet ||
        status !== "active" ||
        !["eligible", "yes", "true", "1"].includes(eligibility)
      )
        return;
      const id = normalizeOwnerKey(
        employee.emp_id ||
          employee.employee_id ||
          employee.employeeId ||
          employee.employee_id_text ||
          "",
      );
      if (id) ids.add(id);
    });
    return ids.size;
  }, [locationEmployeeRows]);
  const localOrgOriginalCount = origSnap[selectedCycle]?.orgCount;
  // The persisted Org Budget Master Original Count is authoritative;
  // localStorage is only a fallback for older schemas without that column.
  const orgOriginalCount =
    orgOriginalCountValue !== null &&
    orgOriginalCountValue !== undefined &&
    String(orgOriginalCountValue).trim() !== ""
      ? amount(orgOriginalCountValue)
      : localOrgOriginalCount !== null &&
          localOrgOriginalCount !== undefined &&
          Number.isFinite(Number(localOrgOriginalCount))
        ? amount(localOrgOriginalCount)
        : total.team0;
  const orgCurrentCount =
    orgCurrentCountValue !== null &&
    orgCurrentCountValue !== undefined &&
    String(orgCurrentCountValue).trim() !== ""
      ? amount(orgCurrentCountValue)
      : employeeRows.length
        ? orgRosterCurrentCount
        : amount(total.team);

  // Saved Tech-Ed percentages remain independent of future Org % changes.
  const previewPct = (row) => {
    if (Object.prototype.hasOwnProperty.call(pending, row.name))
      return Number(pending[row.name]);
    if (Object.prototype.hasOwnProperty.call(staged, row.name))
      return Number(staged[row.name]);
    // An unset Tech-Ed percentage inherits the Org % on first allocation.
    if (!row.pctSet)
      return orgPct !== ""
        ? amount(orgPct)
        : amount(selectedMaster?.budget_percentage);
    return amount(row.pct);
  };

  const previewBudget = (row) => bud(row.base, previewPct(row));
  // The API exposes org_budget_base as the LIVE eligible prior-cycle CTC sum.
  // calculated_budget is the original budget captured on the first applied Org %;
  // do not invalidate that snapshot just because payroll/eligibility changed later.
  const savedOrgOriginal = snapshotBudget(
    selectedMaster?.calculated_budget,
    orgBaseFromRoster,
  );
  const orgApplied = Boolean(selectedMaster?.budget_percentage_is_set);
  const savedOrgPct = amount(selectedMaster?.budget_percentage);
  const orgBase = orgBaseFromRoster;
  const effectiveOrgPct = orgPct === "" ? savedOrgPct : amount(orgPct);
  const orgPctEntered = orgApplied || orgPct !== "";
  // Org budget = org base x Org % / 100.
  const previewOrgBudget = orgPctEntered ? bud(orgBase, effectiveOrgPct) : 0;
  const savedOrgUpdated = orgApplied ? bud(orgBase, savedOrgPct) : 0;
  // Original = snapshot from the first applied Org %.
  const hasValidOrgSnapshot = orgApplied && savedOrgOriginal > 0;
  const derivedOrgOriginal = hasValidOrgSnapshot
    ? savedOrgOriginal
    : orgApplied
      ? savedOrgUpdated
      : previewOrgBudget;
  // First-marked budgets kept in this browser win over server recalculations.
  const cycleSnap = origSnap[selectedCycle] || {};
  const originalOrgBudget =
    orgApplied && cycleSnap.org > 0 ? cycleSnap.org : derivedOrgOriginal;
  const rowOriginal = (row) => {
    const kept = cycleSnap.te && cycleSnap.te[row.canonicalKey];
    return kept > 0 ? kept : row.original;
  };
  // Capture anything not yet kept (first time it is seen with a % applied).
  useEffect(() => {
    if (!selectedCycle || !orgApplied) return;
    const current = origSnap[selectedCycle] || {};
    const next = {
      org: current.org,
      te: { ...(current.te || {}) },
      orgCount: current.orgCount,
      teCount: { ...(current.teCount || {}) },
    };
    let changed = false;
    if (!(next.org > 0) && derivedOrgOriginal > 0) {
      next.org = derivedOrgOriginal;
      changed = true;
    }
    // Org Original Count: freeze once (stored baseline, else today's count).
    const orgSeed =
      amount(selectedMaster?.original_headcount) > 0
        ? amount(selectedMaster?.original_headcount)
        : amount(orgCurrentCount);
    if (!(Number(next.orgCount) > 0) && orgSeed > 0) {
      next.orgCount = orgSeed;
      changed = true;
    }
    rows.forEach((row) => {
      if (row.pctSet && !(next.te[row.canonicalKey] > 0) && row.original > 0) {
        next.te[row.canonicalKey] = row.original;
        changed = true;
      }
      // Count snapshots are frontend-only and captured once after the first
      // allocation. Later roster/delegation changes update Current Count only.
      // Migrate only a known baseline. Never seed Original Count from the
      // live team size on page load; that caused 202 -> 512 to become 512 -> 512.
      const hasStoredCount =
        Number.isFinite(Number(next.teCount[row.canonicalKey])) &&
        next.teCount[row.canonicalKey] !== null &&
        next.teCount[row.canonicalKey] !== undefined &&
        (Number(next.teCount[row.canonicalKey]) > 0 || row.team === 0);
      if (
        row.pctSet &&
        row.team0 > 0 &&
        (row.originalCountNeedsMigration || !hasStoredCount)
      ) {
        next.teCount[row.canonicalKey] = amount(row.team0);
        changed = true;
      }
    });
    if (changed) {
      const all = { ...origSnap, [selectedCycle]: next };
      setOrigSnap(all);
      writeOriginalSnapshots(all);
    }
  }, [
    selectedCycle,
    orgApplied,
    derivedOrgOriginal,
    rows,
    orgCurrentCount,
    origSnap,
  ]);
  const orgPending =
    orgPct !== "" &&
    !!selectedMaster &&
    amount(orgPct) !== Number(selectedMaster.budget_percentage || 0);
  const draftCount = rows.filter(
    (row) =>
      Object.prototype.hasOwnProperty.call(pending, row.name) &&
      Number(pending[row.name]) !== Number(staged[row.name] ?? row.pct),
  ).length;
  const stagedCount = rows.filter(
    (row) =>
      Object.prototype.hasOwnProperty.call(staged, row.name) &&
      Number(staged[row.name]) !== Number(row.pct),
  ).length;
  const pendingCount = draftCount + (orgPending ? 1 : 0);
  const previewTotal = rows.reduce((s, r) => s + previewBudget(r), 0);

  async function applyOrgPercentage() {
    const org = Number(orgPct);
    const cycleId = String(
      selectedCycle ||
        activeCycle?.id ||
        activeCycle?.appraisal_cycle_id ||
        activeCycle?.ROWID ||
        "",
    ).trim();
    if (!cycleId) {
      setError("Select an appraisal cycle before applying the Org %.");
      return;
    }
    if (!Number.isFinite(org) || org < 0 || org > 100) {
      setError("Enter a valid Org % between 0 and 100.");
      return;
    }
    if (orgApplied && org === savedOrgPct) {
      setError("Org % is unchanged. Enter a different % to apply.");
      return;
    }
    if (draftCount || stagedCount) {
      setError(
        "Apply, publish, or discard Tech-ED edits before changing the organization percentage.",
      );
      return;
    }
    setSavingOrg(true);
    setError("");
    const orgBase = orgBaseFromRoster;
    const originalBudget =
      orgApplied && cycleSnap.org > 0
        ? cycleSnap.org
        : hasValidOrgSnapshot
          ? savedOrgOriginal
          : bud(orgBase, org);
    const updatedBudget = bud(orgBase, org);
    const previousOrgPct = amount(selectedMaster?.budget_percentage);
    // "Before" = the Org budget currently in force (base x last saved %), not the
    // figure stored by the server, which may still use the older formula.
    const previousOrgBudget = orgApplied ? savedOrgUpdated : 0;
    const actor = String(
      currentUser.name || currentUser.email || "Unknown user",
    );
    const reason =
      String(orgReason || "").trim() || "Org budget percentage updated";
    try {
      await updateBudget(
        selectedMaster?.id || "",
        {
          appraisal_cycle_id: cycleId,
          budget_percentage: org,
          org_budget_base: orgBase,
          calculated_budget: originalBudget,
          applied_budget: updatedBudget,
          budget_utilized: amount(selectedMaster?.budget_utilized),
        },
        "master",
        false,
      );
      recordBudgetAudit("org", [
        {
          date: new Date().toISOString().slice(0, 10),
          time: new Date().toLocaleTimeString(),
          owner: "Org",
          from: orgApplied ? previousOrgPct : null,
          to: org,
          before: orgApplied ? previousOrgBudget : null,
          after: updatedBudget,
          by: actor,
          reason,
          cycleId,
        },
      ]);

      // Update inherited Tech-Ed rows only. A separately configured override must
      // remain untouched when HR changes the organization default.
      const inheritedRows = rows.filter(
        (row) =>
          !row.pctSet || Math.abs(amount(row.pct) - previousOrgPct) < 0.0001,
      );
      await Promise.all(
        inheritedRows.map((row) =>
          updateBudget(
            row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
            {
              appraisal_cycle_id: cycleId,
              appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
                .trim()
                .split(/\s+-\s+/)[0]
                .slice(0, 20),
              percentage: org,
              budget_base: row.base,
              calculated_budget: rowOriginal(row) || bud(row.base, org),
              applied_budget: bud(row.base, org),
            },
            "distribution",
            false,
          ),
        ),
      );
      await reloadBudget();
      setOrgReason("");
    } catch (saveError) {
      setError(
        saveError.message || "Org % and appraisal cycle could not be saved.",
      );
    } finally {
      setSavingOrg(false);
    }
  }

  function setRowPct(name, value) {
    setPending((p) => ({ ...p, [name]: value }));
  }

  // "% for all": drive every Tech-Ed row's pending percentage from one field.
  // Rows that already sit at that percentage are left alone.
  function applyPctToAll(value) {
    setAllPct(value);
    if (value === "") {
      setPending({});
      return;
    }
    const next = {};
    rows.forEach((row) => {
      if (Number(value) !== Number(staged[row.name] ?? row.pct))
        next[row.name] = value;
    });
    setPending(next);
  }

  function resetRow(name) {
    const value = orgPct;
    const row = rows.find((r) => r.name === name);
    if (Number(value) === row?.pct) {
      setPending((p) => {
        const n = { ...p };
        delete n[name];
        return n;
      });
      setOverrides((o) => {
        const n = { ...o };
        delete n[name];
        return n;
      });
    } else {
      setPending((p) => ({ ...p, [name]: value }));
    }
  }

  const cfgDraftKey =
    cfgMode + ":" + (cfgMode === "fields" ? cfgFields.join(",") : "");
  const cfgChanged = baseConfigured
    ? cfgDraftKey !== savedCfgMode + ":" + savedCfgFields.join(",")
    : Boolean(cfgMode);
  const cfgValid =
    cfgMode === "rewards" || (cfgMode === "fields" && cfgFields.length > 0);
  const hasAllocations =
    orgApplied || rows.some((row) => row.pctSet) || draftCount + stagedCount > 0;

  function toggleCfgField(key) {
    setCfgFields((current) => {
      const next = current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key];
      // Keep the API's field order so the saved value compares stably.
      return BUDGET_BASE_FIELD_OPTIONS.map((option) => option.key).filter(
        (item) => next.includes(item),
      );
    });
  }

  async function calculateBudgetBase(confirmed = false) {
    const cycleId = String(
      selectedCycle ||
        activeCycle?.id ||
        activeCycle?.appraisal_cycle_id ||
        activeCycle?.ROWID ||
        "",
    ).trim();
    if (!cycleId) {
      setError("Select an appraisal cycle before calculating the budget.");
      return;
    }
    if (!cfgValid) {
      setError("Select Previous Total Rewards or at least one field.");
      return;
    }
    const willClear = baseConfigured && cfgChanged && hasAllocations;
    // Ask in the app's own dialog before clearing allocations.
    if (willClear && confirmed !== true) {
      setCfgConfirmOpen(true);
      return;
    }
    setCfgConfirmOpen(false);
    setCfgSaving(true);
    setError("");
    setCfgNotice("");
    try {
      const result = await updateBudget(
        selectedMaster?.id || "",
        {
          appraisal_cycle_id: cycleId,
          fields:
            cfgMode === "rewards" ? [PREVIOUS_TOTAL_REWARDS_KEY] : cfgFields,
        },
        "budgetconfig",
        false,
      );
      if (result?.cleared) {
        // Drop this cycle's first-allocation snapshots kept in the browser.
        const nextSnap = { ...readOriginalSnapshots() };
        delete nextSnap[cycleId];
        writeOriginalSnapshots(nextSnap);
        setOrigSnap(nextSnap);
        setPending({});
        setStaged({});
        setStagedReasons({});
        setRowReasons({});
        setAllPct("");
        setOrgPct("");
        setOrgReason("");
      }
      await reloadBudget();
      setCfgNotice(
        result?.cleared && hasAllocations
          ? "Budget base calculated. The Org % and Tech-ED allocations were cleared: apply them again."
          : "Budget base calculated.",
      );
    } catch (saveError) {
      setError(saveError.message || "The budget base could not be calculated.");
    } finally {
      setCfgSaving(false);
    }
  }

  function discard() {
    setPending({});
    setStaged({});
    setStagedReasons({});
    setRowReasons({});
    setAllPct("");
    setError("");
  }

  // apply()          -> "Apply all": stage every pending Tech-Ed edit.
  // apply("<name>")  -> row "Update": stage just that Tech-Ed's edit.
  async function apply(onlyName) {
    const target = typeof onlyName === "string" ? onlyName : null;
    if (
      !draftCount ||
      (target && !Object.prototype.hasOwnProperty.call(pending, target))
    ) {
      setError(
        "Make a Tech-ED percentage change before selecting Apply changes.",
      );
      return;
    }
    const invalid = rows.find((row) => {
      const value = previewPct(row);
      return !Number.isFinite(value) || value < 0 || value > 100;
    });
    if (invalid) {
      setError(
        "Not applied. " +
          invalid.name +
          ": enter a valid percentage between 0 and 100.",
      );
      return;
    }

    const org =
      orgPct !== ""
        ? amount(orgPct)
        : amount(selectedMaster?.budget_percentage);
    const available = bud(orgBaseFromRoster, org);
    if (previewTotal > available + 0.5) {
      setError(
        "Not applied. Tech-ED Updated Budgets total " +
          money(previewTotal) +
          ", which exceeds the Org Updated Budget of " +
          money(available) +
          ". Reduce one or more Tech-ED percentages.",
      );
      return;
    }

    const updates = rows.filter(
      (row) =>
        Object.prototype.hasOwnProperty.call(pending, row.name) &&
        (!target || row.name === target),
    );
    const reasonFor = (row) =>
      String(rowReasons[row.name] || "").trim() ||
      (Number(pending[row.name]) === org ? "Reset to org %" : "Override");
    setStaged((previous) => {
      const next = { ...previous };
      updates.forEach((row) => {
        next[row.name] = Number(pending[row.name]);
      });
      return next;
    });
    setStagedReasons((previous) => {
      const next = { ...previous };
      updates.forEach((row) => {
        next[row.name] = reasonFor(row);
      });
      return next;
    });
    setPending((previous) => {
      if (!target) return {};
      const next = { ...previous };
      delete next[target];
      return next;
    });
    setRowReasons((previous) => {
      if (!target) return {};
      const next = { ...previous };
      delete next[target];
      return next;
    });
    if (!target) setAllPct("");
    setError("");
    // Apply is intentionally a staging step; the database changes only on Publish.
    // Reload server data after Apply as requested, without dropping the staged preview.
    await reloadBudget();
  }

  // publishChanges()          -> "Publish all": publish every staged Tech-Ed edit.
  // publishChanges("<name>")  -> row "Publish": publish just that Tech-Ed's edit.
  async function publishChanges(onlyName) {
    const target = typeof onlyName === "string" ? onlyName : null;
    if (!stagedCount) {
      setError("Apply at least one percentage change before publishing.");
      return;
    }
    if (
      target
        ? Object.prototype.hasOwnProperty.call(pending, target)
        : draftCount
    ) {
      setError("Apply pending edits before publishing staged changes.");
      return;
    }
    const cycleId = String(
      selectedCycle ||
        activeCycle?.id ||
        activeCycle?.appraisal_cycle_id ||
        activeCycle?.ROWID ||
        "",
    ).trim();
    if (!cycleId) {
      setError("Select an appraisal cycle before publishing budget changes.");
      return;
    }
    setSavingOrg(true);
    setError("");
    try {
      const toPublish = rows.filter(
        (row) =>
          Object.prototype.hasOwnProperty.call(staged, row.name) &&
          (!target || row.name === target),
      );
      const actor = String(
        currentUser.name || currentUser.email || "Unknown user",
      );
      const publishedAt = new Date();
      await Promise.all(
        toPublish.map((row) => {
          const pct = Number(staged[row.name]);
          const budget = bud(row.base, pct);
          return updateBudget(
            row.id && !String(row.id).startsWith("tech-ed-") ? row.id : "",
            {
              appraisal_cycle_id: cycleId,
              appraiser_tech_ed_id: String(row.canonicalKey || row.name || "")
                .trim()
                .split(/\\s+-\\s+/)[0]
                .slice(0, 20),
              percentage: pct,
              budget_base: row.base,
              calculated_budget: String(row.id || "").startsWith("tech-ed-")
                ? budget
                : rowOriginal(row) || budget,
              applied_budget: budget,
              change_reason:
                stagedReasons[row.name] || "Budget percentage published",
            },
            "distribution",
            false,
          );
        }),
      );
      recordBudgetAudit(
        "techEd",
        toPublish.map((row) => {
          const pct = Number(staged[row.name]);
          return {
            date: publishedAt.toISOString().slice(0, 10),
            time: publishedAt.toLocaleTimeString(),
            owner: row.name,
            // First % for this Tech ED has no "old" value.
            from: row.pctSet ? amount(row.pct) : null,
            to: pct,
            before: row.pctSet ? bud(row.base, row.pct) : null,
            after: bud(row.base, pct),
            by: actor,
            reason: stagedReasons[row.name] || "Budget percentage published",
            cycleId,
          };
        }),
      );
      await reloadBudget();
      setOverrides((previous) => {
        const next = { ...previous };
        toPublish.forEach((row) => {
          if (
            Number(staged[row.name]) ===
            amount(orgPct !== "" ? orgPct : selectedMaster?.budget_percentage)
          )
            delete next[row.name];
          else next[row.name] = true;
        });
        return next;
      });
      if (target) {
        setStaged((previous) => {
          const next = { ...previous };
          delete next[target];
          return next;
        });
        setStagedReasons((previous) => {
          const next = { ...previous };
          delete next[target];
          return next;
        });
      } else {
        setStaged({});
        setStagedReasons({});
        setPending({});
        setRowReasons({});
        setAllPct("");
      }
      setError("");
    } catch (saveError) {
      setError(saveError.message || "Budget changes could not be published.");
    } finally {
      setSavingOrg(false);
    }
  }

  // Updated = the saved Org budget; a pending Org % shows as "After pending".
  const displayedOrgUpdated = savedOrgUpdated;
  // Column definitions for the shared header filter (same icon + popup as
  // Employee Master) and the per-column resize.
  const blankable = (v) =>
    v === "" || v === null || v === undefined || !Number.isFinite(Number(v))
      ? ""
      : Number(v);
  const hrColsAll = [
    { key: "name", label: "Tech-ED", kind: "text", get: (r) => String(r.name || "") },
    { key: "base", label: "Budget Base", kind: "number", num: true, get: (r) => blankable(r.base) },
    { key: "pct", label: "% Applied", kind: "number", get: (r) => blankable(previewPct(r)) },
    { key: "original", label: "Original", kind: "number", num: true, get: (r) => blankable(rowOriginal(r)) },
    { key: "updated", label: "Updated", kind: "number", num: true, get: (r) => blankable(r.updated) },
    { key: "origCount", label: "Original Count", kind: "number", num: true, get: (r) => blankable(r.team0) },
    { key: "curCount", label: "Current Count", kind: "number", num: true, get: (r) => blankable(r.team) },
  ];
  const hrCols = hrColsAll.filter(
    (c) =>
      !(c.key === "pct" && pctHidden) &&
      !(c.key === "updated" && updatedHidden) &&
      !((c.key === "origCount" || c.key === "curCount") && teamHidden),
  );
  const visibleColCount = hrCols.length + (reasonHidden ? 0 : 1) + 2;
  const tf = useTableFilters(rows, hrCols);
  const rz = useColumnResize(HR_W);
  const hrKeys = [...hrCols.map((c) => c.key), ...(reasonHidden ? [] : ["reason"]), "update", "last"];
  const visibleRows = tf.rows;
  const visibleTotal = visibleRows.reduce(
    (s2, r) => ({
      base: s2.base + r.base,
      budget: s2.budget + previewBudget(r),
      original: s2.original + rowOriginal(r),
      updated: s2.updated + r.updated,
      team0: s2.team0 + r.team0,
      team: s2.team + r.team,
    }),
    { base: 0, budget: 0, original: 0, updated: 0, team0: 0, team: 0 },
  );
  const displayedUtilized = amount(
    selectedMaster?.budget_utilized ?? selectedMaster?.total_utilization,
  );
  // Allotted = Tech ED budgets already applied (saved or applied-not-published).
  const appliedTotal = rows.reduce((sum, row) => {
    const appliedPct = Object.prototype.hasOwnProperty.call(staged, row.name)
      ? Number(staged[row.name])
      : row.pctSet
        ? amount(row.pct)
        : 0;
    return sum + bud(row.base, appliedPct);
  }, 0);
  const availableAfterAllocation =
    (orgPending ? previewOrgBudget : displayedOrgUpdated) - previewTotal;

  // Presentation-only flags. The Tech-Ed list is shown once an Org % has been saved.
  const cycleLabel = cycleLoading
    ? "Loading…"
    : activeCycle?.name ||
      selectedMaster?.appraisal_cycle_name ||
      "No active cycle";

  const notPublishedCount = rows.filter((row) => !row.pctSet).length;
  const stripMessage = orgPending
    ? "Org % change not applied yet (use Apply org %)"
    : draftCount
      ? draftCount + " pending change" + (draftCount > 1 ? "s" : "")
      : "No pending changes";

  return (
    <div className="bm-root">
      <style>{BUDGET_MASTER_CSS}</style>
      <div className="bm-sheet">
        {budgetError || budgetWarning ? (
          <div role="alert" className="bm-alert bm-alert-warning">
            {budgetError ? (
              <div>
                <b>Budget data could not be loaded:</b> {budgetError}
              </div>
            ) : null}
            {budgetWarning ? (
              <div>
                <b>Budget base:</b> {budgetWarning}
              </div>
            ) : null}
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="bm-alert bm-alert-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              Dismiss ×
            </button>
          </div>
        ) : null}

        <div className="bm-cfg" aria-label="Budget configuration">
          <div className="bm-pan-head">
            <b>Budget Configuration</b>
            <span className="bm-mut">
              Select which fields make up the Budget Base
            </span>
          </div>
          <div className="bm-cfg-row">
            <label className="bm-cfg-opt">
              <input
                type="radio"
                name="bm-cfg-mode"
                checked={cfgMode === "rewards"}
                disabled={!canConfig || cfgSaving}
                onChange={() => setCfgMode("rewards")}
              />
              <span>Previous Total Rewards</span>
            </label>
            <button
              type="button"
              className="bm-info-btn"
              aria-label="What is in Previous Total Rewards"
              aria-expanded={cfgInfoOpen}
              title={PREVIOUS_TOTAL_REWARDS_INFO}
              onClick={() => setCfgInfoOpen((open) => !open)}
            >
              i
            </button>
            <label className="bm-cfg-opt">
              <input
                type="radio"
                name="bm-cfg-mode"
                checked={cfgMode === "fields"}
                disabled={!canConfig || cfgSaving}
                onChange={() => setCfgMode("fields")}
              />
              <span>Select fields from the latest cycle</span>
            </label>
          </div>
          {cfgInfoOpen ? (
            <div className="bm-info-pop" role="note">
              {PREVIOUS_TOTAL_REWARDS_INFO}
            </div>
          ) : null}
          {cfgMode === "fields" ? (
            <div className="bm-cfg-fields">
              {BUDGET_BASE_FIELD_OPTIONS.map((option) => (
                <label key={option.key}>
                  <input
                    type="checkbox"
                    checked={cfgFields.includes(option.key)}
                    disabled={!canConfig || cfgSaving}
                    onChange={() => toggleCfgField(option.key)}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          ) : null}
          <div className="bm-cfg-foot">
            <span
              className={
                "bm-cfg-note" +
                (!baseConfigured || (cfgChanged && hasAllocations)
                  ? " warn"
                  : "")
              }
            >
              {cfgNotice
                ? cfgNotice
                : !baseConfigured
                  ? "Calculate the budget to unlock the Org % and Tech-ED budget."
                  : cfgChanged && hasAllocations
                    ? "Calculating with new fields clears the Org % and Tech-ED allocations."
                    : cfgChanged
                      ? "Not calculated yet."
                      : selectedMaster?.budget_base_legacy
                        ? "Using Previous Total Rewards (this cycle's existing setting)."
                        : "Budget base is calculated from these fields."}
            </span>
            <button
              type="button"
              className="bm-btn bm-btn-main"
              disabled={
                !canConfig ||
                cfgSaving ||
                savingOrg ||
                cycleLoading ||
                !activeCycle ||
                !cfgValid
              }
              onClick={() => calculateBudgetBase()}
            >
              {cfgSaving ? "Calculating…" : "Calculate Budget"}
            </button>
          </div>
        </div>
        {cfgConfirmOpen ? (
          <div
            className="bm-modal"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setCfgConfirmOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setCfgConfirmOpen(false);
            }}
          >
            <div
              className="bm-modal-box"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="bm-cfg-confirm-title"
              aria-describedby="bm-cfg-confirm-text"
            >
              <h3 id="bm-cfg-confirm-title">Change budget fields?</h3>
              <div id="bm-cfg-confirm-text">
                <p>
                  Changing the budget fields clears the Org % and every
                  Tech-ED allocation for <b>{cycleLabel}</b>.
                </p>
                <p>You will need to apply them again.</p>
              </div>
              <div className="bm-modal-foot">
                <button
                  type="button"
                  className="bm-btn"
                  autoFocus
                  onClick={() => setCfgConfirmOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="bm-btn bm-btn-danger"
                  onClick={() => calculateBudgetBase(true)}
                >
                  Clear and recalculate
                </button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="bm-pans">
          <div className="bm-pan">
            <div className="bm-pan-head">
              <b>Org Budget</b>
              <span className="bm-mut">
                Cycle: <b>{cycleLabel}</b>
              </span>
            </div>
            <div className="bm-pan-row">
              {!pctHidden && (
              <label>
                <small>Org %</small>
                <input
                  className={"bm-pin bm-pin-big" + (orgPending ? " ed" : "")}
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="0.00"
                  value={orgPct}
                  disabled={!canEditPct || savingOrg || !baseConfigured}
                  onFocus={selectOnFocus}
                  onChange={(e) => setOrgPct(e.target.value)}
                  aria-label="Organization budget percentage"
                />
              </label>
              )}
              {!reasonHidden && (
              <label className="bm-grow">
                <small>Reason</small>
                <input
                  className="bm-txt"
                  type="text"
                  placeholder="Reason"
                  value={orgReason}
                  disabled={!canEditReason || savingOrg || !baseConfigured}
                  onChange={(e) => setOrgReason(e.target.value)}
                  aria-label="Reason for organization percentage"
                />
              </label>
              )}
              <button
                type="button"
                className="bm-btn bm-btn-main"
                disabled={
                  !canEditPct ||
                  savingOrg ||
                  cycleLoading ||
                  !activeCycle ||
                  !baseConfigured
                }
                title={
                  baseConfigured
                    ? undefined
                    : "Calculate the budget in Budget Configuration first"
                }
                onClick={applyOrgPercentage}
              >
                {savingOrg ? "Saving…" : "Apply org %"}
              </button>
            </div>
          </div>

          {!pctHidden && (
          <div className="bm-pan">
            <div className="bm-pan-head">
              <b>Tech-ED Budget</b>
              <span className="bm-mut">Same % for every Tech-ED</span>
            </div>
            <div className="bm-pan-row">
              <label>
                <small>% for all</small>
                <input
                  className="bm-pin bm-pin-big"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="%"
                  value={allPct}
                  disabled={!canEditPct || !orgApplied || savingOrg}
                  onFocus={selectOnFocus}
                  onChange={(e) => applyPctToAll(e.target.value)}
                  aria-label="Percentage for all Tech-EDs"
                />
              </label>
              <span className="bm-hint"></span>
              <button
                type="button"
                className="bm-btn"
                disabled={!canEditPct || (!pendingCount && !stagedCount)}
                onClick={discard}
              >
                Discard
              </button>
              <button
                type="button"
                className="bm-btn bm-btn-main"
                disabled={!canEditPct || !orgApplied || !draftCount || savingOrg}
                onClick={() => apply()}
              >
                Apply all
              </button>
              <button
                type="button"
                className="bm-btn bm-btn-main"
                disabled={
                  !canEditPct ||
                  !orgApplied ||
                  !stagedCount ||
                  draftCount > 0 ||
                  savingOrg
                }
                onClick={() => publishChanges()}
              >
                {savingOrg ? "Publishing…" : "Publish all"}
              </button>
            </div>
          </div>
          )}
        </div>

        <div className="bm-tiles" aria-label="Organization budget summary">
          <div className="bm-tile">
            <small>Org budget base</small>
            <b>{money(orgBase)}</b>
          </div>
          <div className="bm-tile">
            <small>Original budget</small>
            <b>{orgApplied ? money(originalOrgBudget) : "—"}</b>
          </div>
          {!updatedHidden && (
          <div className="bm-tile bm-tile-hl">
            <small>Updated budget</small>
            <b>{orgApplied ? money(displayedOrgUpdated) : "—"}</b>
            {orgApplied
              ? deltaNode(originalOrgBudget, displayedOrgUpdated)
              : null}
            {orgApplied &&
            orgPending &&
            Math.round(previewOrgBudget) !== Math.round(displayedOrgUpdated) ? (
              <em className="bm-mut">
                After pending: {money(previewOrgBudget)}
              </em>
            ) : null}
          </div>
          )}
          <div className="bm-tile">
            <small>Allotted to Tech-EDs</small>
            <b>
              {orgApplied && displayedOrgUpdated > 0
                ? pct2((appliedTotal / displayedOrgUpdated) * 100)
                : "—"}
            </b>
            {orgApplied ? (
              <em className="bm-mut">
                {money(appliedTotal)} of {money(displayedOrgUpdated)}
                {Math.round(previewTotal) !== Math.round(appliedTotal) &&
                previewOrgBudget > 0
                  ? " · After pending: " +
                    pct2((previewTotal / previewOrgBudget) * 100)
                  : ""}
                {availableAfterAllocation < -0.5
                  ? " · over by " + money(-availableAfterAllocation)
                  : ""}
              </em>
            ) : null}
          </div>
          <div className="bm-tile">
            <small>Budget utilised</small>
            <b>
              {orgApplied && displayedOrgUpdated > 0
                ? pct2((displayedUtilized / displayedOrgUpdated) * 100)
                : "—"}
            </b>
            {orgApplied && displayedOrgUpdated > 0 ? (
              <em className="bm-mut">
                {money(displayedUtilized)} of {money(displayedOrgUpdated)}
              </em>
            ) : null}
          </div>
          {!teamHidden && (
          <div className="bm-tile">
            <small>Team count</small>
            <b>
              {orgApplied ? (
                <>
                  {orgOriginalCount} → {orgCurrentCount}
                </>
              ) : (
                "—"
              )}
            </b>
          </div>
          )}
        </div>

        <span className="bm-chip">Tech-EDs</span>

        <div className="bm-tw">
          <FilterStatus tf={tf} noun="Tech-EDs" />
          <table className="bm-table" style={resizableTableStyle(rz, hrKeys)}>
            <ResizableCols rz={rz} keys={hrKeys} />
            <thead>
              <tr>
                {hrCols.map((c) => (
                  <FilterTh
                    key={c.key}
                    tf={tf}
                    rz={rz}
                    col={c}
                    className={c.num ? "bm-n" : ""}
                    closeOnScroll
                  />
                ))}
                {!reasonHidden && <FilterTh tf={tf} rz={rz} noFilter col={{ key: "reason", label: "Reason" }} />}
                <FilterTh tf={tf} rz={rz} noFilter col={{ key: "update", label: "Update" }} />
                <FilterTh tf={tf} rz={rz} noFilter col={{ key: "last", label: "Last Changed" }} />
              </tr>
            </thead>
            <tbody>
              {orgApplied && rows.length ? (
                visibleRows.map((r, rowIdx) => {
                  const p = previewPct(r);
                  const changing = Number(p) !== r.pct;
                  const hasPending = Object.prototype.hasOwnProperty.call(
                    pending,
                    r.name,
                  );
                  const hasStaged =
                    Object.prototype.hasOwnProperty.call(staged, r.name) &&
                    Number(staged[r.name]) !== Number(r.pct);
                  const open = !!history[r.name];
                  const rowAudit = auditState.techEd.filter(
                    (a) => a.owner === r.name,
                  );
                  const sourceOverride =
                    overrides[r.name] ||
                    (hasPending && Number(p) !== amount(orgPct));
                  const tag = hasStaged
                    ? r.pctSet
                      ? "Change applied · not published (live " +
                        Number(r.pct).toFixed(2) +
                        ")"
                      : "Applied · not published"
                    : !r.pctSet
                      ? "No % yet"
                      : "";
                  return (
                    <FragmentRow key={r.name}>
                      <tr
                        className={
                          "bm-data " +
                          (rowIdx % 2 ? "bm-be" : "bm-bo") +
                          (hasPending ? " bm-edrow" : "")
                        }
                      >
                        <td className="bm-rl">
                          {r.name}
                          {tag ? (
                            <>
                              {" "}
                              <span className="bm-tag">{tag}</span>
                            </>
                          ) : null}
                        </td>
                        <td className="bm-n">
                          {money(r.base)}
                        </td>
                        {!pctHidden && (
                        <td className="bm-in">
                          <div className="bm-pin-cell">
                            <input
                              className={"bm-pin" + (hasPending ? " ed" : "")}
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              placeholder="Enter %"
                              value={p}
                              disabled={!canEditPct}
                              onFocus={selectOnFocus}
                              title={
                                changing
                                  ? Number(r.pct).toFixed(2) +
                                    " → " +
                                    Number(p).toFixed(2) +
                                    " (not applied yet)"
                                  : undefined
                              }
                              onChange={(e) =>
                                setRowPct(r.name, e.target.value)
                              }
                              aria-label={"Percentage for " + r.name}
                            />
                          </div>
                          {sourceOverride ? (
                            <div className="bm-source">
                              <span className="bm-source-override">
                                Override
                              </span>
                              <button
                                type="button"
                                className="bm-text-action"
                                disabled={!canEditPct}
                                onClick={() => resetRow(r.name)}
                              >
                                Reset to org %
                              </button>
                            </div>
                          ) : null}
                        </td>
                        )}
                        <td className="bm-n">
                          {money(rowOriginal(r))}
                        </td>
                        {!updatedHidden && (
                          <td className="bm-n bm-calc">
                            {money(r.updated)}
                          </td>
                        )}
                        {!teamHidden && (
                          <>
                            <td className="bm-n">
                              {r.team0}
                            </td>
                            <td className="bm-n">
                              {r.team}
                            </td>
                          </>
                        )}
                        {!reasonHidden && (
                        <td>
                          <input
                            type="text"
                            className="bm-txt bm-reason"
                            placeholder="Reason (optional)"
                            value={
                              rowReasons[r.name] ?? stagedReasons[r.name] ?? ""
                            }
                            disabled={!canEditReason || (!hasPending && !hasStaged)}
                            readOnly={!hasPending && hasStaged}
                            onChange={(e) =>
                              setRowReasons((x) => ({
                                ...x,
                                [r.name]: e.target.value,
                              }))
                            }
                            aria-label={"Reason for " + r.name}
                          />
                        </td>
                        )}
                        <td className="bm-ract">
                          <button
                            type="button"
                            className="bm-hbtn bm-hbtn-apply"
                            disabled={!canEditPct || !hasPending || savingOrg}
                            onClick={() => apply(r.name)}
                          >
                            Apply
                          </button>{" "}
                          <button
                            type="button"
                            className="bm-hbtn bm-hbtn-pub"
                            disabled={
                              !canEditPct ||
                              !hasStaged ||
                              hasPending ||
                              savingOrg
                            }
                            onClick={() => publishChanges(r.name)}
                          >
                            Publish
                          </button>
                        </td>
                        <td>
                          {canAudit ? (
                            <button
                              type="button"
                              className="bm-hbtn"
                              aria-expanded={open}
                              onClick={() =>
                                setHistory((x) => ({
                                  ...x,
                                  [r.name]: !x[r.name],
                                }))
                              }
                            >
                              History {open ? "▴" : "▾"}
                            </button>
                          ) : (
                            <span className="bm-mut">—</span>
                          )}
                        </td>
                      </tr>
                      {open && canAudit ? (
                        <tr className="bm-sub">
                          <td colSpan={visibleColCount}>
                            <div className="bm-hist">
                              <AuditTable rows={rowAudit} />
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </FragmentRow>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={visibleColCount} className="bm-empty">
                    {!orgApplied
                      ? "Press Apply org % to load the Tech-ED list from the Appraisal Sheet."
                      : budgetLoading
                        ? "Loading Tech-ED budget rows…"
                        : "No Tech-ED assignments were found for this appraisal cycle."}
                  </td>
                </tr>
              )}
              {orgApplied && rows.length ? (
                <tr className="bm-tot">
                  <td>Total</td>
                  <td className="bm-n">{money(visibleTotal.base)}</td>
                  {!pctHidden && <td></td>}
                  <td className="bm-n">{money(visibleTotal.original)}</td>
                  {!updatedHidden && <td className="bm-n">{money(visibleTotal.updated)}</td>}
                  {!teamHidden && (
                    <>
                      <td className="bm-n">{visibleTotal.team0}</td>
                      <td className="bm-n">{visibleTotal.team}</td>
                    </>
                  )}
                  {!reasonHidden && <td></td>}
                  <td></td>
                  <td></td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="bm-foot">
          {!orgApplied
            ? "Apply org % first to load the Tech-ED list"
            : stripMessage +
              (stagedCount
                ? " · " + stagedCount + " applied, not published"
                : "") +
              (notPublishedCount
                ? " · " +
                  notPublishedCount +
                  " Tech-ED" +
                  (notPublishedCount > 1 ? "s" : "") +
                  " not published"
                : "")}
        </div>
      </div>
    </div>
  );
}

/* tbody can hold several <tr> per item; a fragment keeps the table valid. */
function FragmentRow({ children }) {
  return <>{children}</>;
}

function HRAuditTrail() {
  const {
    techEdOwners = [],
    employeeRows = [],
    activeBudgetCycleId = "",
    budgetAuditLog = [],
  } = useBudget();
  const [selectedCycleType] = useSelectedCycleType();
  // The Tech-Ed filter must come from the budget roster. The old screen
  // referenced an undefined local variable named "rows" and crashed on mount.
  const rows = useMemo(() => {
    const seen = new Set();
    return techEdOwners
      .map((item) => {
        const value = ownerName(
          item.assignment || item.name || item.employee_id || item.row_id,
          employeeRows,
        );
        return { name: value };
      })
      .filter((item) => {
        const key = normalizeOwnerKey(item.name);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [techEdOwners, employeeRows]);
  const [orgDates, setOrgDates] = useState({ from: "", to: "" });
  const [tedDates, setTedDates] = useState({ from: "", to: "" });
  const [filter, setFilter] = useState("all");
  const [legacyAuditState, setLegacyAuditState] = useState(() => readBudgetAudit());
  const exceptionalAuditState = useMemo(() => ({
    org: budgetAuditLog
      .filter((entry) => entry.level === "org")
      .map((entry) => ({ ...entry, owner: "Org", from: entry.before, to: entry.after, before: null, after: null, cycleId: activeBudgetCycleId })),
    techEd: budgetAuditLog
      .filter((entry) => entry.level === "techEd")
      .map((entry) => {
        const owner = techEdOwners.find((item) =>
          normalizeOwnerKey(item.employee_id || item.assignment || item.name) === normalizeOwnerKey(entry.name),
        );
        return {
          ...entry,
          owner: owner?.assignment || ownerName(entry.name, employeeRows),
          from: entry.before,
          to: entry.after,
          before: null,
          after: null,
          cycleId: activeBudgetCycleId,
        };
      }),
  }), [budgetAuditLog, activeBudgetCycleId, employeeRows, techEdOwners]);
  const auditState = String(selectedCycleType || "").toLowerCase() === "exceptional"
    ? exceptionalAuditState
    : legacyAuditState;

  useEffect(() => {
    const refreshAudit = () => setLegacyAuditState(readBudgetAudit());
    refreshAudit();
    if (typeof window !== "undefined") {
      window.addEventListener("appraisal:budget-audit-updated", refreshAudit);
      window.addEventListener("storage", refreshAudit);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener(
          "appraisal:budget-audit-updated",
          refreshAudit,
        );
        window.removeEventListener("storage", refreshAudit);
      }
    };
  }, []);

  // Local audit entries are retained for historical reference but the current
  // screen only shows entries belonging to the Active appraisal cycle.
  const orgRows = auditState.org.filter(
    (r) =>
      Boolean(activeBudgetCycleId) &&
      String(r.cycleId || "") === String(activeBudgetCycleId) &&
      (!orgDates.from || r.date >= orgDates.from) &&
      (!orgDates.to || r.date <= orgDates.to),
  );
  const tedRows = auditState.techEd.filter(
    (r) =>
      Boolean(activeBudgetCycleId) &&
      String(r.cycleId || "") === String(activeBudgetCycleId) &&
      (!tedDates.from || r.date >= tedDates.from) &&
      (!tedDates.to || r.date <= tedDates.to) &&
      (filter === "all" || r.owner === filter),
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="px-1 text-right text-[11px] text-slate-600">
        Audit lines can't be edited or deleted
      </div>
      <section
        className="overflow-hidden rounded-[10px] border bg-white"
        style={{ borderColor: BORDER }}
      >
        <div
          className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
          style={{ background: NAVY }}
        >
          {String(selectedCycleType || '').toLowerCase() === 'exceptional' ? 'Org Amount — Audit Trail' : 'Org % — Audit Trail'}
        </div>
        <div className="p-3.5">
          <AuditTable
            rows={orgRows}
            dateFilter={orgDates}
            onDateFilter={setOrgDates}
            showOwner={false}
            budgetLabel="Org Budget"
            amountMode={String(selectedCycleType || "").toLowerCase() === "exceptional"}
          />
        </div>
      </section>
      <section
        className="overflow-hidden rounded-[10px] border bg-white"
        style={{ borderColor: BORDER }}
      >
        <div
          className="px-3 py-1.5 text-left text-[12.5px] font-semibold text-white"
          style={{ background: NAVY }}
        >
          {String(selectedCycleType || '').toLowerCase() === 'exceptional' ? 'Tech-ED Amount — Audit Trail' : 'Tech-ED % — Audit Trail'}
        </div>
        <div className="flex items-center gap-2 border-b border-[#e1e5eb] px-3.5 py-2 text-[12px]">
          <label>
            Tech-ED
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="ml-2 h-7 rounded border border-[#cbd3df] px-2"
            >
              <option value="all">All</option>
              {rows.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="p-3.5">
          <AuditTable
            rows={tedRows}
            dateFilter={tedDates}
            onDateFilter={setTedDates}
            ownerLabel="Tech-ED"
            amountMode={String(selectedCycleType || "").toLowerCase() === "exceptional"}
          />
        </div>
      </section>
    </div>
  );
}

/* =====================================================================
   PAGE SWITCH
   ===================================================================== */

function ExceptionalTechEdBudgetView() {
  const user = useCatalystUser();
  const { budgetDistributionRows = [], techEdOwners = [], activeBudgetCycleId = "", loading, error } = useBudget();
  const userAliases = [
    user?.empId, user?.emp_id, user?.employee_id, user?.employeeId,
    user?.id, user?.row_id, user?.ROWID, user?.user_id, user?.userId,
    user?.email, user?.email_id, user?.name, user?.display_name,
    [user?.first_name, user?.last_name].filter(Boolean).join(" "),
  ].map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
  const owner = techEdOwnerForLogin(techEdOwners, user, (item) =>
    [item?.employee_id, item?.row_id, item?.ROWID, item?.assignment, item?.name, item?.email, item?.email_id]
      .filter(Boolean)
      .some((value) => userAliases.includes(String(value).trim().toLowerCase())),
  );
  const identities = [
    ...userAliases,
    owner?.employee_id, owner?.row_id, owner?.ROWID, owner?.assignment, owner?.name,
    owner?.email, owner?.email_id,
  ].map((value) => String(value || "").trim().toLowerCase()).filter(Boolean);
  const row = budgetDistributionRows.find((item) => {
    if (String(item.appraisal_cycle_id || "") !== String(activeBudgetCycleId)) return false;
    const rowAliases = [
      item.appraiser_tech_ed_id, item.tech_ed_id, item.tech_ed, item.appraiser_tech_ed,
    ].flatMap((value) => {
      const raw = String(value || "").trim().toLowerCase();
      return raw ? [raw, ...raw.split(/\s+-\s+/)] : [];
    });
    return rowAliases.some((alias) => identities.includes(alias));
  }) || null;
  const allocated = Number(row?.applied_budget ?? row?.calculated_budget) || 0;
  const utilised = Number(row?.total_utilization ?? row?.budget_utilized) || 0;
  const remaining = allocated - utilised;
  const money = (value) => formatMoney(Number.isFinite(Number(value)) ? Number(value) : 0);
  const label = String(owner?.assignment || owner?.name || user?.name || "My Exceptional Budget");
  return (
    <div className="w-full rounded-xl border border-[#D5DFEB] bg-white p-4 text-[#0f1f33] shadow-sm">
      <h2 className="text-[17px] font-bold text-[#102A43]">My Exceptional Budget</h2>
      <p className="mt-1 text-[12px] text-slate-500">{label}</p>
      {error ? <p className="mt-3 text-[12px] text-red-600">{error}</p> : null}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-[#D5DFEB] bg-[#F8FAFC] p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Allocated Amount</div>
          <div className="mt-2 text-[22px] font-bold text-[#102A43]">{money(allocated)}</div>
        </div>
        <div className="rounded-lg border border-[#D5DFEB] p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Utilised</div>
          <div className="mt-2 text-[22px] font-bold text-[#102A43]">{money(utilised)}</div>
        </div>
        <div className="rounded-lg border border-[#D5DFEB] p-4">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Remaining</div>
          <div className={"mt-2 text-[22px] font-bold " + (remaining < 0 ? "text-red-600" : "text-emerald-700")}>{money(remaining)}</div>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-slate-500">{loading ? "Loading your Exceptional allocation…" : row ? "This view shows only your Tech-Ed allocation. Comp Manager distribution is not enabled for Exceptional cycles." : "No Exceptional Budget allocation has been assigned to your Tech-Ed account for the selected cycle."}</p>
    </div>
  );
}

function ExceptionalBudgetPage() {
  const {
    budgetMasterRows = [], budgetDistributionRows = [], techEdOwners = [],
    activeBudgetCycleId = "", currentUser = {}, updateBudget, reload, loading,
  } = useBudget();
  const access = useAccess();
  const roleKey = String(currentUser.role || access.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isHr = ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(roleKey) || access.role === "locationHr";
  const isLocationHr = access.role === "locationHr" || roleKey === "locationhr";
  const canEdit = isHr && access.canScreen("budgetAllocation", "edit") &&
    (isLocationHr || access.canAction("changeBudgetConfig"));
  const master = budgetMasterRows.find((row) => String(row.appraisal_cycle_id || "") === String(activeBudgetCycleId)) || null;
  const allocations = budgetDistributionRows.filter((row) => String(row.appraisal_cycle_id || "") === String(activeBudgetCycleId));
  const allocationPager = usePagination(allocations, 10);
  const [orgAmount, setOrgAmount] = useState("");
  const [techEdChoice, setTechEdChoice] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cycleName, setCycleName] = useState("");
  const [editingAllocationId, setEditingAllocationId] = useState("");
  const [allocationDraft, setAllocationDraft] = useState("");

  useEffect(() => {
    setOrgAmount(master?.org_budget_base !== undefined && master?.org_budget_base !== null
      ? String(master.org_budget_base)
      : master?.applied_budget !== undefined && master?.applied_budget !== null ? String(master.applied_budget) : "");
  }, [master?.id, master?.org_budget_base, master?.applied_budget]);

  useEffect(() => {
    let mounted = true;
    if (!activeBudgetCycleId) {
      setCycleName("");
      return () => { mounted = false; };
    }
    payrollCycleRequest("cycles").then((cycles) => {
      if (!mounted) return;
      const cycle = (Array.isArray(cycles) ? cycles : []).find((item) =>
        String(item.id ?? item.appraisal_cycle_id ?? item.cycle_id ?? item.ROWID ?? "") === String(activeBudgetCycleId),
      );
      setCycleName(String(cycle?.name || cycle?.cycle_name || cycle?.appraisal_cycle_name || master?.appraisal_cycle_name || ""));
    }).catch(() => { if (mounted) setCycleName(String(master?.appraisal_cycle_name || "")); });
    return () => { mounted = false; };
  }, [activeBudgetCycleId, master?.appraisal_cycle_name]);

  const numberValue = (value) => {
    const parsed = Number(String(value ?? "").replace(/[₹,\s]/g, ""));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  const money = (value) => formatMoney(numberValue(value));
  const ownerValue = (owner) => String(owner?.employee_id || owner?.emp_id || owner?.assignment || owner?.name || owner?.row_id || "").trim();
  const ownerLabel = (owner) => {
    const raw = String(owner?.assignment || owner?.name || ownerValue(owner));
    const id = String(owner?.employee_id || owner?.emp_id || "").trim();
    const name = String(owner?.name || "").trim();
    return id && name ? id + " - " + name : raw;
  };
  const ownerKey = (value) => String(value || "").trim().toLowerCase().split(/\s+-\s+/)[0];
  const alreadyAdded = new Set(allocations.flatMap((row) =>
    [
      row.appraiser_tech_ed,
      row.appraiser_tech_ed_id,
      row.tech_ed_id,
      row.tech_ed,
    ].map(ownerKey).filter(Boolean),
  ));
  const availableOwners = techEdOwners.filter((owner) => {
    const identities = [owner.employee_id, owner.row_id, owner.assignment]
      .map(ownerKey).filter(Boolean);
    return identities.length > 0 && !identities.some((identity) => alreadyAdded.has(identity));
  });
  const totalAllocated = allocations.reduce((sum, row) => sum + numberValue(row.applied_budget), 0);
  const orgBudget = numberValue(orgAmount);
  const savedOrgBudget = numberValue(master?.org_budget_base ?? master?.applied_budget);
  const orgBudgetSaved = Boolean(master) && Math.abs(orgBudget - savedOrgBudget) < 0.5;
  const orgRemaining = orgBudget - totalAllocated;

  const saveOrgBudget = async () => {
    const value = numberValue(orgAmount);
    if (!activeBudgetCycleId) return setError("Select an Exceptional appraisal cycle first.");
    if (!orgAmount.trim() || value <= 0) return setError("Enter a valid Org budget amount.");
    if (value + 0.5 < totalAllocated) return setError("The Org budget cannot be lower than the amount already allocated to Tech-Eds.");
    setSaving(true); setError(""); setSuccess("");
    try {
      await updateBudget(master?.id || "", {
        appraisal_cycle_id: activeBudgetCycleId, budget_percentage: 0,
        org_budget_base: value, calculated_budget: value, applied_budget: value,
        budget_utilized: Number(master?.budget_utilized) || 0,
      }, "master", false);
      await reload();
      setSuccess("Org budget amount saved.");
    } catch (e) {
      setError(e?.message || "Could not save the Org budget amount.");
    } finally { setSaving(false); }
  };

  const addTechEd = async () => {
    const owner = techEdOwners.find((item) => ownerValue(item) === techEdChoice);
    const techEdId = ownerValue(owner).split(/\s+-\s+/)[0].trim();
    const value = numberValue(newAmount);
    if (!techEdId) return setError("Select a Tech-Ed.");
    if (!orgBudgetSaved || savedOrgBudget <= 0) return setError("Save the Org Budget Base Amount before adding a Tech-Ed allocation.");
    if (!newAmount.trim() || value <= 0) return setError("Enter a valid Tech-Ed allocation amount.");
    if (value > orgRemaining + 0.5) return setError("The allocation exceeds the remaining Org budget.");
    setSaving(true); setError(""); setSuccess("");
    try {
      await updateBudget("", {
        appraisal_cycle_id: activeBudgetCycleId, appraiser_tech_ed_id: techEdId,
        percentage: null, budget_base: value, calculated_budget: value,
        applied_budget: value, total_utilization: 0,
      }, "distribution", false);
      await reload();
      setTechEdChoice(""); setNewAmount("");
      setSuccess("Tech-Ed allocation added.");
    } catch (e) {
      setError(e?.message || "Could not add the Tech-Ed allocation.");
    } finally { setSaving(false); }
  };

  const updateAllocation = async (row, raw) => {
    const value = numberValue(raw);
    const otherAllocated = totalAllocated - numberValue(row.applied_budget);
    if (!orgBudgetSaved) {
      setError("Save the Org Budget Base Amount before changing Tech-Ed allocations.");
      return false;
    }
    if (!String(raw).trim() || !Number.isFinite(value) || value < 0) {
      setError("Enter a valid allocation amount (zero or greater).");
      return false;
    }
    const alreadyUtilized = numberValue(row.total_utilization ?? row.budget_utilized);
    if (value + 0.5 < alreadyUtilized) {
      setError("The allocation cannot be lower than the amount already utilised (" + money(alreadyUtilized) + ").");
      return false;
    }
    if (otherAllocated + value > savedOrgBudget + 0.5) {
      setError("This change exceeds the Org budget. Reduce the amount or increase the Org Budget Base Amount first.");
      return false;
    }
    setSaving(true); setError(""); setSuccess("");
    try {
      await updateBudget(row.id, {
        budget_base: value,
        calculated_budget: value,
        applied_budget: value,
      }, "distribution", false);
      await reload();
      setSuccess("Tech-Ed allocation updated.");
      return true;
    } catch (e) {
      setError(e?.message || "Could not update the Tech-Ed allocation. Check your access and the selected appraisal cycle.");
      return false;
    } finally { setSaving(false); }
  };

  return (
    <div className="w-full rounded-xl border border-[#D5DFEB] bg-white p-4 text-[#0f1f33] shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold text-[#102A43]">Exceptional Budget</h2>
          <p className="mt-1 text-[12px] text-slate-500">{cycleName || "Selected Exceptional cycle"} · {activeBudgetCycleId || "No cycle selected"}</p>
        </div>
        <span className="rounded-md bg-[#EEF3FA] px-3 py-1.5 text-[12px] font-semibold text-[#1e3a5f]">Org → Tech-Ed</span>
      </div>
      {error ? <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div> : null}
      {success ? <div className="mb-3 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-[12px] text-green-700">{success}</div> : null}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-[#D5DFEB] bg-[#F8FAFC] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Org Budget Base Amount</div>
          {canEdit ? (
            <div className="mt-2 flex gap-2">
              <input aria-label="Org budget amount" type="number" min="0" value={orgAmount} onChange={(e) => { setOrgAmount(e.target.value); setError(""); }} className="h-9 min-w-0 flex-1 rounded-md border border-[#CBD5E1] bg-white px-2 text-[13px]" placeholder="Enter amount" />
              <button type="button" onClick={saveOrgBudget} disabled={saving || loading} className="h-9 rounded-md bg-[#102A43] px-3 text-[12px] font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Save"}</button>
            </div>
          ) : <div className="mt-2 text-[20px] font-bold">{money(master?.org_budget_base ?? master?.applied_budget)}</div>}
        </div>
        <div className="rounded-lg border border-[#D5DFEB] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tech-Ed Allocated</div>
          <div className="mt-2 text-[20px] font-bold">{money(totalAllocated)}</div>
        </div>
        <div className="rounded-lg border border-[#D5DFEB] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Org Remaining</div>
          <div className={"mt-2 text-[20px] font-bold " + (orgRemaining < -0.5 ? "text-red-600" : "text-emerald-700")}>{money(orgRemaining)}</div>
        </div>
      </div>
      {canEdit ? (
        <div className="mb-4 rounded-lg border border-[#D5DFEB] p-3">
          <div className="mb-2 text-[13px] font-bold text-[#102A43]">Add Tech-Ed Allocation</div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[minmax(220px,1fr)_220px_auto]">
            <select value={techEdChoice} onChange={(e) => { setTechEdChoice(e.target.value); setError(""); }} className="h-9 rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px]">
              <option value="">Select Tech-Ed</option>
              {availableOwners.map((owner, index) => <option key={ownerValue(owner) || index} value={ownerValue(owner)}>{ownerLabel(owner)}</option>)}
            </select>
            <input type="number" min="0" value={newAmount} onChange={(e) => { setNewAmount(e.target.value); setError(""); }} placeholder="Allocation amount" className="h-9 rounded-md border border-[#CBD5E1] px-2 text-[12px]" />
            <button type="button" onClick={addTechEd} disabled={saving || !activeBudgetCycleId || !orgBudgetSaved || orgRemaining <= 0} className="h-9 rounded-md bg-[#2F6FED] px-4 text-[12px] font-semibold text-white disabled:opacity-50">Add Tech-ED</button>
          </div>
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border border-[#D5DFEB]">
        <table className="w-full min-w-[920px] border-collapse text-[12px]">
          <thead className="bg-[#E6EEF8] text-[#1e3a5f]">
            <tr>
              <th className="border-b border-[#C9D8EC] px-3 py-2 text-left">Tech-Ed</th>
              <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Allocated Amount</th>
              <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Utilised</th>
              <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Remaining</th>
              <th className="border-b border-[#C9D8EC] px-3 py-2 text-right">Utilisation %</th>
              {canEdit ? <th className="border-b border-[#C9D8EC] px-3 py-2 text-left">Action</th> : null}
            </tr>
          </thead>
          <tbody>
            {allocations.length ? allocationPager.pageRows.map((row) => {
              const allocated = numberValue(row.applied_budget);
              const utilized = numberValue(row.total_utilization ?? row.budget_utilized);
              const remaining = allocated - utilized;
              const owner = techEdOwners.find((item) =>
                ownerValue(item).split(/\s+-\s+/)[0].trim().toLowerCase() === String(row.appraiser_tech_ed_id || "").toLowerCase(),
              );
              const label = owner ? ownerLabel(owner) : String(row.appraiser_tech_ed_id || "Tech-Ed");
              return <tr key={row.id} className="odd:bg-white even:bg-[#F8FAFC]">
                <td className="border-b border-[#E5E7EB] px-3 py-2 font-semibold">{label}</td>
                <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">
                  {canEdit && editingAllocationId === String(row.id) ? (
                    <input
                      aria-label={"Allocation amount for " + label}
                      type="number"
                      min="0"
                      step="0.01"
                      value={allocationDraft}
                      onChange={(e) => { setAllocationDraft(e.target.value); setError(""); }}
                      disabled={saving}
                      className="h-8 w-36 rounded border border-[#CBD5E1] px-2 text-right"
                    />
                  ) : money(allocated)}
                </td>
                <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">{money(utilized)}</td>
                <td className="border-b border-[#E5E7EB] px-3 py-2 text-right font-semibold">{money(remaining)}</td>
                <td className="border-b border-[#E5E7EB] px-3 py-2 text-right">{allocated > 0 ? ((utilized / allocated) * 100).toFixed(2) + "%" : "0.00%"}</td>
                {canEdit ? (
                  <td className="border-b border-[#E5E7EB] px-3 py-2">
                    {editingAllocationId === String(row.id) ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={saving || !allocationDraft.trim()}
                          onClick={async () => {
                            const saved = await updateAllocation(row, allocationDraft);
                            if (saved) {
                              setEditingAllocationId("");
                              setAllocationDraft("");
                            }
                          }}
                          className="rounded bg-[#102A43] px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                        >
                          {saving ? "Saving…" : "Save"}
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => { setEditingAllocationId(""); setAllocationDraft(""); setError(""); }}
                          className="rounded border border-[#CBD5E1] px-3 py-1.5 text-[11px] font-semibold text-slate-600 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setEditingAllocationId(String(row.id));
                          setAllocationDraft(String(allocated));
                          setError("");
                          setSuccess("");
                        }}
                        className="rounded border border-[#2F6FED] px-3 py-1.5 text-[11px] font-semibold text-[#1D4ED8] disabled:opacity-50"
                      >
                        Edit amount
                      </button>
                    )}
                  </td>
                ) : null}
              </tr>;
            }) : <tr><td colSpan={canEdit ? 6 : 5} className="px-3 py-8 text-center text-slate-500">{loading ? "Loading Exceptional Budget…" : "No Tech-Ed allocations added for this cycle."}</td></tr>}
          </tbody>
        </table>
        <ExceptionalPager pager={allocationPager} label="Tech-EDs" />
      </div>
      <p className="mt-3 text-[11px] text-slate-500">Exceptional allocations are fixed amounts. Comp Manager distribution is not included.</p>
    </div>
  );
}

export function BudgetMasterPage() {
  const user = useCatalystUser();
  const role = String(user?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const access = useAccess();
  const isHR = ["hr", "globalhr", "humanresources", "hroperation", "locationhr"].includes(role) || access.role === "locationHr";
  const canAudit = access.canAction("viewAudit");
  const [selectedCycleType] = useSelectedCycleType();
  const [tab, setTab] = useState("budget");
  const exceptional = String(selectedCycleType || "").toLowerCase() === "exceptional";
  const tabClass = (active) =>
    "h-11 border-b-2 px-1.5 text-[14px] transition-colors " +
    (active
      ? "border-[#102A43] font-extrabold text-[#102A43]"
      : "border-transparent font-semibold text-[#4B5563] hover:text-[#102A43]");
  useEffect(() => { setTab("budget"); }, [selectedCycleType]);
  return (
    <div className="w-full" style={{ fontFamily: '"Inter", ui-sans-serif, system-ui, sans-serif', fontVariantNumeric: "tabular-nums", color: "#0f1f33" }}>
      {isHR ? (
        <>
          <div role="tablist" className="mb-2.5 flex items-center gap-5 border-b border-[#E5E7EB] bg-white px-5">
            <button type="button" role="tab" aria-selected={tab === "budget"} onClick={() => setTab("budget")} className={tabClass(tab === "budget")}>
              {exceptional ? "Exceptional Budget" : "Annual Budget"}
            </button>
            {canAudit && (
              <button type="button" role="tab" aria-selected={tab === "audit"} onClick={() => setTab("audit")} className={tabClass(tab === "audit")}>
                Audit Trail
              </button>
            )}
          </div>
          {tab === "budget" || !canAudit
            ? exceptional ? <ExceptionalBudgetPage /> : <HRApplyBudget />
            : <HRAuditTrail />}
        </>
      ) : (
        exceptional ? <ExceptionalTechEdBudgetView /> : <TechEdBudgetMasterPage />
      )}
    </div>
  );
}
export { TechEdBudgetMasterPage };