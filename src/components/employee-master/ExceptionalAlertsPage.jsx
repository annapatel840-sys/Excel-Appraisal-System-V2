// import { useEffect, useState } from "react";
// import { DEFAULT_ALERTS, STORE_KEYS, loadMatrix, readStore, stamp, writeStore } from "./exceptionalConfigStore";

// /*
//  * HR Operations › Exceptional › Alerts
//  * Which alerts are on, who each one goes to, and the threshold where it has one.
//  * Alerts show in the Actions tab of the person they go to.
//  */

// const inputCls = "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500";
// const hint = "text-xs text-slate-500";
// const thCls = "px-3 py-2 text-left text-xs font-bold text-slate-500";

// function load() {
//   const saved = readStore(STORE_KEYS.alerts, null);
//   const list = Array.isArray(saved?.alerts) ? saved.alerts : [];
//   return {
//     // keep the standard alerts, overlaying what HR saved
//     alerts: DEFAULT_ALERTS.map((a) => {
//       const s = list.find((x) => x.key === a.key) || {};
//       return { ...a, on: s.on ?? a.on, to: s.to ?? a.to, param: s.param ?? a.param };
//     }),
//     log: Array.isArray(saved?.log) ? saved.log : [],
//   };
// }

// export function ExceptionalAlertsPage({ readOnly = false, actor = "HR" }) {
//   const [state, setState] = useState(load);
//   const roles = loadMatrix().roles.map((r) => r.role).filter(Boolean);
//   const recipients = [...roles, "Tech-ED"];

//   useEffect(() => {
//     writeStore(STORE_KEYS.alerts, state);
//   }, [state]);

//   const patch = (i, p, what) =>
//     setState((s) => ({
//       alerts: s.alerts.map((a, idx) => (idx === i ? { ...a, ...p } : a)),
//       log: [...s.log, { at: stamp(), by: actor, what }].slice(-100),
//     }));

//   return (
//     <div className="space-y-3 p-1 font-sans">
//       <div>
//         <h3 className="text-base font-bold text-[#12304F]">Alerts on the Dashboard</h3>
//         <p className={hint}>Shown in the Actions tab of the person they go to. An alert clears once it is acted on or dismissed.</p>
//       </div>
//       {readOnly && (
//         <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
//           View only. Only HR can change these settings.
//         </div>
//       )}
//       <div className="overflow-x-auto rounded-lg border border-slate-200">
//         <table className="w-full min-w-[640px] border-collapse text-sm">
//           <thead className="bg-slate-50">
//             <tr>{["On", "Alert", "Goes To", "Threshold"].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr>
//           </thead>
//           <tbody>
//             {state.alerts.map((a, i) => {
//               // These recipients are fixed by the alert itself.
//               const fixed = a.to === "Current approver" || (a.to === "Tech-ED" && a.key !== "over");
//               return (
//                 <tr key={a.key} className="border-t border-slate-100">
//                   <td className="px-3 py-2">
//                     <input type="checkbox" className="size-4" checked={a.on} disabled={readOnly} onChange={(e) => patch(i, { on: e.target.checked }, `Alert “${a.label}” → ${e.target.checked ? "on" : "off"}`)} />
//                   </td>
//                   <td className="px-3 py-2 font-bold text-[#12304F]">{a.label}</td>
//                   <td className="px-3 py-2">
//                     {fixed ? (
//                       a.to
//                     ) : (
//                       <select className={`${inputCls} w-48`} value={a.to} disabled={readOnly} onChange={(e) => patch(i, { to: e.target.value }, `Alert “${a.label}” goes to ${e.target.value}`)}>
//                         {(recipients.includes(a.to) ? recipients : [a.to, ...recipients]).map((r) => <option key={r}>{r}</option>)}
//                       </select>
//                     )}
//                   </td>
//                   <td className="px-3 py-2">
//                     {a.param != null && (
//                       <input
//                         type="number"
//                         min={0}
//                         className={`${inputCls} w-24`}
//                         value={a.param}
//                         disabled={readOnly}
//                         onChange={(e) => patch(i, { param: Number(e.target.value) || 0 }, `Alert “${a.label}” threshold → ${Number(e.target.value) || 0}`)}
//                       />
//                     )}
//                   </td>
//                 </tr>
//               );
//             })}
//           </tbody>
//         </table>
//       </div>
//       {state.log.length > 0 && (
//         <div className="border-t border-slate-200 pt-3">
//           <h4 className="mb-1 text-sm font-bold text-[#12304F]">Change Log</h4>
//           {state.log.slice(-12).reverse().map((x, i) => <div key={i} className={`py-0.5 ${hint}`}>{x.at} · {x.by} · {x.what}</div>)}
//         </div>
//       )}
//     </div>
//   );
// }

// export default ExceptionalAlertsPage;
