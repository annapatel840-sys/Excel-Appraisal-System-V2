// import { useEffect, useState } from "react";
// import { titleCase } from "./exceptionalConfigStore";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
// import { matchesCycleLocation, useSelectedLocation } from "@/lib/location-store";

// /*
//  * HR Operations › Exceptional › Annual cycle & auto-withdraw
//  * Read-only: shows the next Annual cycle (from the Appraisal Cycle Master) and
//  * the Exceptional requests that would be withdrawn when it starts.
//  */

// const norm = (v) => String(v ?? "").trim().toLowerCase();
// const first = (row, keys) => {
//   for (const k of keys) if (row?.[k] != null && String(row[k]).trim() !== "") return String(row[k]);
//   return "";
// };
// const dateText = (v) => (v ? String(v).slice(0, 10) : "—");
// const CLOSED = ["approved", "rejected", "cancelled"];

// export function ExceptionalAnnualPage() {
//   const [location] = useSelectedLocation();
//   const [state, setState] = useState({ loading: true, error: "", annual: null, exceptional: null, open: [] });

//   useEffect(() => {
//     let cancelled = false;
//     (async () => {
//       try {
//         const cycles = await payrollCycleRequest("cycles", { fresh: true });
//         const rows = (Array.isArray(cycles) ? cycles : []).filter((c) => !c.archived && matchesCycleLocation(c, location));
//         const kind = (c) => norm(first(c, ["process", "cycle_process", "type", "cycle_type", "name"]));
//         const annual = rows.find((c) => kind(c).includes("annual") && norm(c.status) !== "active" && norm(c.status) !== "closed")
//           || rows.find((c) => kind(c).includes("annual")) || null;
//         const exceptional = rows.find((c) => kind(c).includes("exceptional") && norm(c.status) === "active") || null;
//         let open = [];
//         if (exceptional) {
//           const reqs = await payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId: exceptional.id || exceptional.ROWID } });
//           open = (Array.isArray(reqs) ? reqs : []).filter((r) => !CLOSED.includes(norm(r.request_status)));
//         }
//         if (!cancelled) setState({ loading: false, error: "", annual, exceptional, open });
//       } catch (e) {
//         if (!cancelled) setState({ loading: false, error: e?.message || "Unable to load cycles.", annual: null, exceptional: null, open: [] });
//       }
//     })();
//     return () => { cancelled = true; };
//   }, [location]);

//   const { loading, error, annual, exceptional, open } = state;

//   return (
//     <div className="space-y-4 p-1 font-sans">
//       <div>
//         <h3 className="text-base font-bold text-[#12304F]">Annual Cycle and Auto-Withdraw</h3>
//         <p className="text-xs text-slate-500">The next Annual cycle comes from the Appraisal Cycle Master.</p>
//       </div>
//       {loading && <p className="text-sm text-slate-500">Loading cycles…</p>}
//       {error && <p className="text-sm text-red-600">{error}</p>}

//       {!loading && !error && (
//         <>
//           <dl className="grid max-w-xl grid-cols-[180px_1fr] gap-y-1 text-sm">
//             <dt className="text-slate-500">Next Annual cycle</dt>
//             <dd className="font-bold text-[#12304F]">{annual ? first(annual, ["name", "cycle_name", "cycleName"]) || "—" : "None Set Up"}</dd>
//             <dt className="text-slate-500">Status</dt>
//             <dd className="font-bold text-[#12304F]">{annual ? titleCase(first(annual, ["status"])) || "—" : "—"}</dd>
//             <dt className="text-slate-500">Starts</dt>
//             <dd className="font-bold text-[#12304F]">{annual ? dateText(first(annual, ["start_date", "startDate", "from", "start", "opens"])) : "—"}</dd>
//           </dl>

//           <p className="max-w-3xl text-sm text-slate-600">
//             When the Annual cycle starts, every Exceptional request that is not closed (Draft, Sent back, In approval, or Withdrawn and not sent again) is
//             withdrawn by System. Reserved budget is released. The Exceptional cycle is then archived.
//           </p>

//           <dl className="grid max-w-xl grid-cols-[180px_1fr] gap-y-1 text-sm">
//             <dt className="text-slate-500">Exceptional cycle</dt>
//             <dd className="font-bold text-[#12304F]">{exceptional ? first(exceptional, ["name", "cycle_name", "cycleName"]) || "Active" : "No Active Exceptional Cycle"}</dd>
//             <dt className="text-slate-500">Open requests now</dt>
//             <dd className="font-bold text-[#12304F]">{open.length}</dd>
//           </dl>
//           {open.length > 0 && (
//             <p className="max-w-3xl text-xs text-slate-500">
//               {open.map((r) => `${r.emp_name || r.employee_name || r.emp_id || "Employee"} (${r.request_status || "Open"})`).join(", ")}
//             </p>
//           )}
//           <p className="text-xs text-slate-500">To start or change the Annual cycle, use Master › Appraisal Cycle Master.</p>
//         </>
//       )}
//     </div>
//   );
// }

// export default ExceptionalAnnualPage;
