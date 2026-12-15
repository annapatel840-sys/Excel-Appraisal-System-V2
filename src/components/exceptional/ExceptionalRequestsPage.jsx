// import { useCallback, useEffect, useMemo, useState } from "react";
// import { useCatalystUser } from "@/lib/catalyst-auth";
// import { matchesCycleLocation, useSelectedLocation } from "@/lib/location-store";
// import { useAccess } from "@/lib/access-store";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
// import { AppShell } from "@/components/appraisal/AppShell";

// const norm = (value) => String(value ?? "").trim().toLowerCase();
// const rowId = (row) => String(row?.ROWID || row?.rowid || row?.id || "");
// const dateText = (value) => value ? String(value).slice(0, 10) : "—";
// const historyItems = (value) => { try { const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value; return Array.isArray(parsed) ? parsed : []; } catch { return []; } };

// function ExceptionalRequestsContent() {
//   const user = useCatalystUser();
//   const access = useAccess();
//   const [location] = useSelectedLocation();
//   const role = norm(access.role || user?.role).replace(/[^a-z0-9]/g, "");
//   const isTechEd = role.includes("teched");
//   const isHr = role.includes("hr") || role === "locationhr";
//   const isLocationHr = access.role === "locationHr" || role === "locationhr";
//   const effectiveLocation = isLocationHr ? (access.scope?.location || access.assignedLocation || location) : location;
//   const [cycle, setCycle] = useState(null);
//   const [addOpen, setAddOpen] = useState(false);
//   const [employees, setEmployees] = useState([]);
//   const [requests, setRequests] = useState([]);
//   const [selected, setSelected] = useState([]);
//   const [search, setSearch] = useState("");
//   const [reason, setReason] = useState("");
//   const [justification, setJustification] = useState("");
//   const [effectiveDate, setEffectiveDate] = useState("");
//   const [busy, setBusy] = useState(false);
//   const [error, setError] = useState("");
//   const [notice, setNotice] = useState("");
//   const [historyOpen, setHistoryOpen] = useState("");
//   const [reviewTarget, setReviewTarget] = useState(null);
//   const [reviewRemarks, setReviewRemarks] = useState("");

//   const load = useCallback(async () => {
//     setError("");
//     const cycles = await payrollCycleRequest("cycles", { fresh: true });
//     const cycleRows = Array.isArray(cycles) ? cycles : [];
//     const active = cycleRows.find((item) =>
//       norm(item.process || item.cycle_process || item.type || item.cycle_type || item.name).includes("exceptional") &&
//       norm(item.status) === "active" && !item.archived && !item.hidden &&
//       matchesCycleLocation(item, effectiveLocation)
//     );
//     setCycle(active || null);
//     if (!active) { setRequests([]); setEmployees([]); return; }
//     const cycleId = active.id || active.ROWID;
//     const [requestRows, employeeRows] = await Promise.all([
//       payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }),
//       isTechEd ? payrollCycleRequest("exceptional-employees", { fresh: true, query: { cycleId } }) : Promise.resolve([]),
//     ]);
//     setRequests(Array.isArray(requestRows) ? requestRows : []);
//     setEmployees(Array.isArray(employeeRows) ? employeeRows : []);
//   }, [effectiveLocation, isTechEd]);

//   useEffect(() => {
//     if (new URLSearchParams(window.location.search).get("add") === "1") {
//       setAddOpen(true);
//       const url = new URL(window.location.href);
//       url.searchParams.delete("add");
//       window.history.replaceState({}, "", url.pathname + url.search);
//     }
//   }, []);

//   useEffect(() => {
//     load().catch((e) => setError(e?.message || "Unable to load Exceptional requests."));
//   }, [load]);

//   const existingEmpIds = useMemo(() => new Set(requests
//     .filter((row) => !["rejected", "withdrawn", "cancelled"].includes(norm(row.request_status)))
//     .map((row) => norm(row.emp_id))), [requests]);
//   const candidates = useMemo(() => employees.filter((row) => {
//     const term = norm(search);
//     return !existingEmpIds.has(norm(row.empId)) &&
//       (!term || [row.empId, row.name, row.designation].some((v) => norm(v).includes(term)));
//   }), [employees, existingEmpIds, search]);

//   const submit = async () => {
//     if (!cycle || !selected.length) { setError("Select at least one employee."); return; }
//     if (!reason.trim() || !justification.trim()) { setError("Request reason and justification are required."); return; }
//     setBusy(true); setError(""); setNotice("");
//     try {
//       await payrollCycleRequest("exceptional-requests", {
//         method: "POST",
//         body: { action: "create", cycleId: cycle.id || cycle.ROWID, employeeIds: selected, request_reason: reason, justification, effective_date: effectiveDate },
//       });
//       setSelected([]); setReason(""); setJustification(""); setEffectiveDate(""); setAddOpen(false);
//       setNotice("Request submitted to the assigned HR approver.");
//       await load();
//     } catch (e) { setError(e?.message || "Could not submit request."); }
//     finally { setBusy(false); }
//   };

//   const performReview = async (row, action, remarks = "") => {
//     setBusy(true); setError(""); setNotice("");
//     try {
//       await payrollCycleRequest("exceptional-requests", {
//         method: "POST", body: { action, requestId: rowId(row), remarks },
//       });
//       setReviewTarget(null);
//       setReviewRemarks("");
//       setNotice(action === "approve"
//         ? "Approved. The employee is now eligible for Exceptional Delegation. Generate Delegation before generating the Appraisal Sheet."
//         : action === "reject" ? "Request rejected."
//           : action === "send_back" ? "Request sent back to Tech-Ed with the review remarks."
//             : "Request withdrawn.");
//       await load();
//     } catch (e) { setError(e?.message || "Could not update request."); }
//     finally { setBusy(false); }
//   };

//   const review = (row, action) => {
//     if (action === "send_back" || action === "reject") {
//       setReviewTarget({ row, action });
//       setReviewRemarks("");
//       return;
//     }
//     return performReview(row, action);
//   };

//   const resubmit = async (row) => {
//     setBusy(true); setError(""); setNotice("");
//     try {
//       await payrollCycleRequest("exceptional-requests", {
//         method: "POST",
//         body: { action: "resubmit", requestId: rowId(row), request_reason: row.request_reason, justification: row.justification, effective_date: row.effective_date },
//       });
//       setNotice("Request resubmitted to the assigned HR approver.");
//       await load();
//     } catch (e) { setError(e?.message || "Could not resubmit request."); }
//     finally { setBusy(false); }
//   };

//   const navigate = (path) => {
//     window.history.pushState({}, "", path);
//     window.dispatchEvent(new PopStateEvent("popstate"));
//   };

//   return <div className="mx-auto min-h-full max-w-6xl space-y-5 bg-[#EEF1F5] p-4">
//     <div className="flex flex-wrap items-start justify-between gap-3">
//       <div>
//         <p className="text-xs font-semibold uppercase tracking-wide text-[#14A3A3]">Exceptional workflow</p>
//         <h1 className="text-2xl font-semibold text-[#12304F]">Exceptional Appraisal Requests</h1>
//         <p className="mt-1 text-sm text-slate-500">{cycle?.name || cycle?.cycle_name || "No active Exceptional cycle"} · {effectiveLocation}</p>
//       </div>
//       <div className="flex items-center gap-2">
//         {isTechEd && cycle ? <button className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95" onClick={() => setAddOpen(true)}>Add Employee</button> : null}
//         <button className="rounded-md border border-slate-300 px-3 py-2 text-sm text-[#12304F] hover:bg-slate-50" onClick={() => load().catch(e => setError(e.message))}>Refresh</button>
//       </div>
//     </div>
//     {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
//     {notice && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
//     {!cycle && <div className="rounded-lg border bg-white p-6 text-sm text-slate-600">There is no active, open Exceptional cycle for the selected location.</div>}

//     {addOpen && cycle && isTechEd ? <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6" role="presentation">
//       <section role="dialog" aria-modal="true" aria-labelledby="exceptional-add-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
//         <header className="flex items-start justify-between gap-4 bg-[#12304F] px-5 py-4 text-white">
//           <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200">Exceptional · {cycle.name || cycle.cycle_name}</p><h2 id="exceptional-add-title" className="mt-1 text-lg font-semibold">Add Employee</h2><p className="mt-1 text-xs text-slate-200">Select active Employee Master employees assigned to your Tech-Ed team and this cycle location</p></div>
//           <button type="button" onClick={() => setAddOpen(false)} aria-label="Close" className="rounded-md px-2 py-1 text-xl leading-none text-white/80 hover:bg-white/10 hover:text-white">×</button>
//         </header>
//         <div className="space-y-4 overflow-y-auto p-5">
//           <div className="flex flex-wrap items-center justify-between gap-2"><label className="text-sm font-semibold text-[#12304F]">Select employees</label><span className="rounded-full bg-[#EEF2F7] px-3 py-1 text-xs font-semibold text-[#12304F]">{selected.length} selected</span></div>
//           <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee name, ID or designation" className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#14A3A3] focus:ring-2 focus:ring-blue-100"/>
//           <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
//             {candidates.slice(0,150).map(row => <label key={row.masterRowId || row.empId} className="flex cursor-pointer items-center gap-3 px-3 py-3 text-sm hover:bg-slate-50">
//               <input type="checkbox" disabled={busy} checked={selected.includes(row.empId)} onChange={e => setSelected(old => e.target.checked ? [...old,row.empId] : old.filter(x => x !== row.empId))} className="size-4 accent-[#173B63]"/>
//               <span className="min-w-0 flex-1"><span className="font-semibold text-[#12304F]">{row.name}</span><span className="ml-2 text-slate-500">{row.empId}</span><span className="mt-0.5 block text-xs text-slate-500">{row.designation || "—"} · {row.location || "—"} · DOJ {row.doj || "—"}</span></span>
//               <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">{row.workStatus || row.status || "Active"}</span>
//             </label>)}
//             {!candidates.length && <p className="p-5 text-center text-sm text-slate-500">No matching active employees available to add.</p>}
//           </div>
//           {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
//           <div className="grid gap-3 md:grid-cols-2">
//             <label className="space-y-1 text-xs font-semibold text-slate-600">Request reason *
//               <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Enter request reason" maxLength={200} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"/>
//             </label>
//             <label className="space-y-1 text-xs font-semibold text-slate-600">Effective date
//               <input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"/>
//             </label>
//             <label className="space-y-1 text-xs font-semibold text-slate-600 md:col-span-2">Justification *
//               <textarea value={justification} onChange={e => setJustification(e.target.value)} placeholder="Explain why this employee should be considered for an Exceptional appraisal" maxLength={255} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800"/>
//             </label>
//           </div>
//         </div>
//         <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
//           <span className="text-xs text-slate-500">Submitting sends the request to the assigned Location HR or Global HR</span>
//           <div className="flex gap-2"><button type="button" onClick={() => setAddOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-[#12304F]">Cancel</button><button type="button" disabled={busy || !selected.length || !reason.trim() || !justification.trim()} onClick={submit} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Submitting…" : "Submit for HR Approval"}</button></div>
//         </footer>
//       </section>
//     </div> : null}

//     {reviewTarget ? <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6">
//       <section role="dialog" aria-modal="true" aria-labelledby="exceptional-review-title" className="w-full max-w-lg overflow-hidden rounded-xl border border-[#D7DCE3] bg-white shadow-2xl">
//         <header className="bg-[#12304F] px-5 py-4 text-white">
//           <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-200">Exceptional request review</p>
//           <h2 id="exceptional-review-title" className="mt-1 text-lg font-semibold">{reviewTarget.action === "send_back" ? "Send back to Tech-Ed" : "Reject request"}</h2>
//           <p className="mt-1 text-xs text-slate-200">{reviewTarget.row.employee_name || reviewTarget.row.emp_id} · {reviewTarget.row.emp_id}</p>
//         </header>
//         <div className="space-y-2 p-5">
//           <label className="block text-sm font-semibold text-[#334155]">{reviewTarget.action === "send_back" ? "Changes required *" : "Rejection reason *"}</label>
//           <textarea value={reviewRemarks} onChange={e => setReviewRemarks(e.target.value)} maxLength={255} rows={4} placeholder={reviewTarget.action === "send_back" ? "Explain what the Tech-Ed needs to correct..." : "Explain why this request is being rejected..."} className="w-full rounded-lg border border-[#D7DCE3] px-3 py-2 text-sm outline-none focus:border-[#14A3A3] focus:ring-2 focus:ring-teal-100"/>
//           <p className="text-xs text-slate-500">This remark is saved in the request history and audit trail.</p>
//         </div>
//         <footer className="flex justify-end gap-2 border-t border-[#D7DCE3] bg-[#EEF2F7] px-5 py-4">
//           <button type="button" disabled={busy} onClick={() => setReviewTarget(null)} className="rounded-md border border-[#D7DCE3] bg-white px-4 py-2 text-sm font-medium text-[#12304F]">Cancel</button>
//           <button type="button" disabled={busy || !reviewRemarks.trim()} onClick={() => performReview(reviewTarget.row, reviewTarget.action, reviewRemarks)} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Saving…" : reviewTarget.action === "send_back" ? "Send back" : "Confirm rejection"}</button>
//         </footer>
//       </section>
//     </div> : null}

//     <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
//       <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
//         <div><h2 className="font-semibold text-[#12304F]">{isHr ? "Approval Inbox" : "My Exceptional Requests"}</h2><p className="text-xs text-slate-500">Requests are isolated to the selected Exceptional cycle.</p></div>
//         <div className="flex flex-wrap gap-2">
//           <button onClick={() => navigate("/exceptional-sheet")} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#12304F]">Appraisal Sheet</button>
//           <button onClick={() => navigate(isHr ? "/employee-master?tab=eligibility" : "/employee-master?tab=delegation")} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#12304F]">{isHr ? "Eligibility List" : "Delegation"}</button>
//         </div>
//       </div>
//       <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
//         <thead className="bg-[#EEF2F7] text-xs uppercase text-slate-500"><tr>{["Request","Type","Cycle","Details","Reason","Status","Action"].map(x => <th key={x} className="px-3 py-3">{x}</th>)}</tr></thead>
//         <tbody className="divide-y divide-slate-100">
//           {requests.map(row => <tr key={rowId(row)}>
//             <td className="px-3 py-3"><b className="text-[#12304F]">{rowId(row)}</b><span className="mt-1 block text-xs text-slate-500">{row.submitted_by_name || row.created_by || "Tech-Ed"} · {dateText(row.created_at || row.CREATEDTIME)}</span></td>
//             <td className="px-3 py-3">{row.request_type || "Exceptional Appraisal"}</td>
//             <td className="px-3 py-3 whitespace-normal">{cycle?.name || cycle?.cycle_name || "Exceptional"}</td>
//             <td className="max-w-[300px] whitespace-normal px-3 py-3"><b className="text-[#12304F]">{row.employee_name || row.emp_id}</b><span className="ml-2 text-xs text-slate-500">{row.emp_id}</span><span className="mt-1 block text-xs text-slate-600">{row.justification || "—"}</span>{row.effective_date ? <span className="mt-1 block text-xs text-slate-500">Effective {dateText(row.effective_date)}</span> : null}</td>
//             <td className="max-w-[220px] whitespace-normal px-3 py-3">{row.request_reason || "—"}</td>
//             <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${norm(row.request_status) === "approved" ? "bg-emerald-50 text-emerald-700" : norm(row.request_status) === "rejected" ? "bg-red-50 text-red-700" : norm(row.request_status) === "sent back" ? "bg-amber-50 text-amber-700" : norm(row.request_status) === "withdrawn" ? "bg-slate-100 text-slate-600" : "bg-teal-50 text-teal-700"}`}>{row.request_status}</span><span className="mt-1 block text-xs text-slate-500">{row.approval_step || "—"}</span></td>
//             <td className="px-3 py-3"><div className="flex flex-wrap gap-2">{isHr && norm(row.request_status) === "in approval" ? <><button disabled={busy} onClick={() => review(row, "approve")} className="text-xs font-semibold text-emerald-700">Approve</button><button disabled={busy} onClick={() => review(row, "send_back")} className="text-xs font-semibold text-amber-700">Send back</button><button disabled={busy} onClick={() => review(row, "reject")} className="text-xs font-semibold text-red-700">Reject</button></> : null}{isTechEd && norm(row.request_status) === "sent back" ? <><button disabled={busy} onClick={() => resubmit(row)} className="text-xs font-semibold text-[#12304F]">Resubmit</button><button disabled={busy} onClick={() => review(row, "withdraw")} className="text-xs font-semibold text-red-700">Withdraw</button></> : null}{isTechEd && norm(row.request_status) === "in approval" ? <button disabled={busy} onClick={() => review(row, "withdraw")} className="text-xs font-semibold text-red-700">Withdraw</button> : null}<button onClick={() => setHistoryOpen(historyOpen === rowId(row) ? "" : rowId(row))} className="text-xs font-medium text-[#14A3A3]">History</button></div></td>
//           </tr>)}
//           {requests.map(row => historyOpen === rowId(row) ? <tr key={rowId(row) + "-history"}><td colSpan="7" className="bg-slate-50 px-4 py-3"><div className="space-y-3">{historyItems(row.history).map((entry, index) => <div key={index} className="flex gap-3 text-xs"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#14A3A3]"/><div className="min-w-0"><p className="font-semibold text-[#12304F]">{entry.action || entry.status || "Updated"} <span className="font-normal text-slate-500">· {entry.status || ""}</span></p><p className="mt-0.5 text-slate-600">{entry.by || "System"} · {entry.at || "Time unavailable"}</p>{entry.remarks ? <p className="mt-1 text-slate-600">{entry.remarks}</p> : null}</div></div>)}{!historyItems(row.history).length ? <p className="text-xs text-slate-500">No history recorded.</p> : null}</div></td></tr> : null)}
//           {!requests.length && <tr><td colSpan="7" className="px-4 py-10 text-center text-sm text-slate-500">No Exceptional requests for this cycle yet.</td></tr>}
//         </tbody>
//       </table></div>
//     </section>
//   </div>;
// }

// export function ExceptionalRequestsPage() {
//   return <AppShell><ExceptionalRequestsContent /></AppShell>;
// }

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useAppraisal } from "@/lib/appraisal-store";
import { onlyMyTechEdTeam, useEmployeeMasterRows } from "./techEdTeam";
import { matchesCycleLocation, useSelectedLocation } from "@/lib/location-store";
import { useAccess } from "@/lib/access-store";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { afterExceptionalReview } from "@/lib/exceptional-letters";
import { AppShell } from "@/components/appraisal/AppShell";
import { ExceptionalPager, usePagination } from "./ExceptionalPagination";

const norm = (value) => String(value ?? "").trim().toLowerCase();
const rowId = (row) => String(row?.ROWID || row?.rowid || row?.id || "");
const dateText = (value) => value ? String(value).slice(0, 10) : "—";
const historyItems = (value) => { try { const parsed = typeof value === "string" ? JSON.parse(value || "[]") : value; return Array.isArray(parsed) ? parsed : []; } catch { return []; } };

function ExceptionalRequestsContent() {
  const user = useCatalystUser();
  const { rows: rosterRows = [] } = useAppraisal();
  const access = useAccess();
  const [location] = useSelectedLocation();
  const role = norm(access.role || user?.role).replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const isHr = role.includes("hr") || role === "locationhr" || role.includes("financecontroller");
  const isLocationHr = access.role === "locationHr" || role === "locationhr";
  const effectiveLocation = isLocationHr ? (access.scope?.location || access.assignedLocation || location) : location;
  const [cycle, setCycle] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [requests, setRequests] = useState([]);
  const pager = usePagination(requests, 10);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [justification, setJustification] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [historyOpen, setHistoryOpen] = useState("");
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRemarks, setReviewRemarks] = useState("");

  const load = useCallback(async () => {
    setError("");
    const cycles = await payrollCycleRequest("cycles", { fresh: true });
    const cycleRows = Array.isArray(cycles) ? cycles : [];
    const active = cycleRows.find((item) =>
      norm(item.process || item.cycle_process || item.type || item.cycle_type || item.name).includes("exceptional") &&
      norm(item.status) === "active" && !item.archived && !item.hidden &&
      matchesCycleLocation(item, effectiveLocation)
    );
    setCycle(active || null);
    if (!active) { setRequests([]); setEmployees([]); return; }
    const cycleId = active.id || active.ROWID;
    const [requestRows, employeeRows] = await Promise.all([
      payrollCycleRequest("exceptional-requests", { fresh: true, query: { cycleId } }),
      isTechEd ? payrollCycleRequest("exceptional-employees", { fresh: true, query: { cycleId } }) : Promise.resolve([]),
    ]);
    setRequests(Array.isArray(requestRows) ? requestRows : []);
    setEmployees(Array.isArray(employeeRows) ? employeeRows : []);
  }, [effectiveLocation, isTechEd]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") === "1") {
      setAddOpen(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("add");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e?.message || "Unable to load Exceptional requests."));
  }, [load]);

  const existingEmpIds = useMemo(() => new Set(requests
    .filter((row) => !["rejected", "withdrawn", "cancelled"].includes(norm(row.request_status)))
    .map((row) => norm(row.emp_id))), [requests]);
  // Tech-ED: only the employees whose Tech-ED is this login.
  const masterTechEd = useEmployeeMasterRows(isTechEd); // Employee Master: Appraiser Tech-ED
  const team = useMemo(() => (isTechEd ? onlyMyTechEdTeam(employees, user, rosterRows, masterTechEd.rows) : employees), [isTechEd, employees, user, rosterRows, masterTechEd.rows]);
  const candidates = useMemo(() => team.filter((row) => {
    const term = norm(search);
    return !existingEmpIds.has(norm(row.empId)) &&
      (!term || [row.empId, row.name, row.designation].some((v) => norm(v).includes(term)));
  }), [team, existingEmpIds, search]);

  const submit = async () => {
    if (!cycle || !selected.length) { setError("Select at least one employee."); return; }
    if (!reason.trim() || !justification.trim()) { setError("Request reason and justification are required."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "create", cycleId: cycle.id || cycle.ROWID, employeeIds: selected, request_reason: reason, justification, effective_date: effectiveDate },
      });
      setSelected([]); setReason(""); setJustification(""); setEffectiveDate(""); setAddOpen(false);
      setNotice("Request submitted to the assigned HR approver.");
      await load();
    } catch (e) { setError(e?.message || "Could not submit request."); }
    finally { setBusy(false); }
  };

  const performReview = async (row, action, remarks = "") => {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await payrollCycleRequest("exceptional-requests", {
        method: "POST", body: { action, requestId: rowId(row), remarks },
      });
      setReviewTarget(null);
      setReviewRemarks("");
      setNotice(action === "approve"
        ? "Approved. The employee is now eligible for Exceptional Delegation. Generate Delegation before generating the Appraisal Sheet."
        : action === "reject" ? "Request rejected."
          : action === "send_back" ? "Request sent back to Tech-Ed with the review remarks."
            : "Request withdrawn.");
      await load();
      // Final approval of an appraisal: make that employee's Exceptional letter now.
      if (action === "approve") await afterExceptionalReview(result, { cycleId: cycle?.id || cycle?.ROWID, actor: user?.name || "HR" });
    } catch (e) { setError(e?.message || "Could not update request."); }
    finally { setBusy(false); }
  };

  const review = (row, action) => {
    if (action === "send_back" || action === "reject") {
      setReviewTarget({ row, action });
      setReviewRemarks("");
      return;
    }
    return performReview(row, action);
  };

  const resubmit = async (row) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await payrollCycleRequest("exceptional-requests", {
        method: "POST",
        body: { action: "resubmit", requestId: rowId(row), request_reason: row.request_reason, justification: row.justification, effective_date: row.effective_date },
      });
      setNotice("Request resubmitted to the assigned HR approver.");
      await load();
    } catch (e) { setError(e?.message || "Could not resubmit request."); }
    finally { setBusy(false); }
  };

  const navigate = (path) => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  return <div className="mx-auto min-h-full max-w-6xl space-y-5 bg-[#EEF1F5] p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-[#14A3A3]">Exceptional workflow</p>
        <h1 className="text-2xl font-semibold text-[#12304F]">Exceptional Appraisal Requests</h1>
        <p className="mt-1 text-sm text-slate-500">{cycle?.name || cycle?.cycle_name || "No active Exceptional cycle"} · {effectiveLocation}</p>
      </div>
      <div className="flex items-center gap-2">
        {isTechEd && cycle ? <button className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95" onClick={() => setAddOpen(true)}>Add Employee</button> : null}
        <button className="rounded-md border border-slate-300 px-3 py-2 text-sm text-[#12304F] hover:bg-slate-50" onClick={() => load().catch(e => setError(e.message))}>Refresh</button>
      </div>
    </div>
    {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {!cycle && <div className="rounded-lg border bg-white p-6 text-sm text-slate-600">There is no active, open Exceptional cycle for the selected location.</div>}

    {addOpen && cycle && isTechEd ? <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="exceptional-add-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 bg-[#12304F] px-5 py-4 text-white">
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-200">Exceptional · {cycle.name || cycle.cycle_name}</p><h2 id="exceptional-add-title" className="mt-1 text-lg font-semibold">Add Employee</h2><p className="mt-1 text-xs text-slate-200">Select active Employee Master employees assigned to your Tech-Ed team and this cycle location</p></div>
          <button type="button" onClick={() => setAddOpen(false)} aria-label="Close" className="rounded-md px-2 py-1 text-xl leading-none text-white/80 hover:bg-white/10 hover:text-white">×</button>
        </header>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><label className="text-sm font-semibold text-[#12304F]">Select employees</label><span className="rounded-full bg-[#EEF2F7] px-3 py-1 text-xs font-semibold text-[#12304F]">{selected.length} selected</span></div>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search employee name, ID or designation" className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-[#14A3A3] focus:ring-2 focus:ring-blue-100"/>
          <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
            {candidates.slice(0,150).map(row => <label key={row.masterRowId || row.empId} className="flex cursor-pointer items-center gap-3 px-3 py-3 text-sm hover:bg-slate-50">
              <input type="checkbox" disabled={busy} checked={selected.includes(row.empId)} onChange={e => setSelected(old => e.target.checked ? [...old,row.empId] : old.filter(x => x !== row.empId))} className="size-4 accent-[#173B63]"/>
              <span className="min-w-0 flex-1"><span className="font-semibold text-[#12304F]">{row.name}</span><span className="ml-2 text-slate-500">{row.empId}</span><span className="mt-0.5 block text-xs text-slate-500">{row.designation || "—"} · {row.location || "—"} · DOJ {row.doj || "—"}</span></span>
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">{row.workStatus || row.status || "Active"}</span>
            </label>)}
            {!candidates.length && <p className="p-5 text-center text-sm text-slate-500">No matching active employees available to add.</p>}
          </div>
          {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-slate-600">Request reason *
              <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Enter request reason" maxLength={200} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"/>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-600">Effective date
              <input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-normal text-slate-800"/>
            </label>
            <label className="space-y-1 text-xs font-semibold text-slate-600 md:col-span-2">Justification *
              <textarea value={justification} onChange={e => setJustification(e.target.value)} placeholder="Explain why this employee should be considered for an Exceptional appraisal" maxLength={255} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-800"/>
            </label>
          </div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4">
          <span className="text-xs text-slate-500">Submitting sends the request to the assigned Location HR or Global HR</span>
          <div className="flex gap-2"><button type="button" onClick={() => setAddOpen(false)} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-[#12304F]">Cancel</button><button type="button" disabled={busy || !selected.length || !reason.trim() || !justification.trim()} onClick={submit} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Submitting…" : "Submit for HR Approval"}</button></div>
        </footer>
      </section>
    </div> : null}

    {reviewTarget ? <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/55 p-3 sm:p-6">
      <section role="dialog" aria-modal="true" aria-labelledby="exceptional-review-title" className="w-full max-w-lg overflow-hidden rounded-xl border border-[#D7DCE3] bg-white shadow-2xl">
        <header className="bg-[#12304F] px-5 py-4 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-200">Exceptional request review</p>
          <h2 id="exceptional-review-title" className="mt-1 text-lg font-semibold">{reviewTarget.action === "send_back" ? "Send back to Tech-Ed" : "Reject request"}</h2>
          <p className="mt-1 text-xs text-slate-200">{reviewTarget.row.employee_name || reviewTarget.row.emp_id} · {reviewTarget.row.emp_id}</p>
        </header>
        <div className="space-y-2 p-5">
          <label className="block text-sm font-semibold text-[#334155]">{reviewTarget.action === "send_back" ? "Changes required *" : "Rejection reason *"}</label>
          <textarea value={reviewRemarks} onChange={e => setReviewRemarks(e.target.value)} maxLength={255} rows={4} placeholder={reviewTarget.action === "send_back" ? "Explain what the Tech-Ed needs to correct..." : "Explain why this request is being rejected..."} className="w-full rounded-lg border border-[#D7DCE3] px-3 py-2 text-sm outline-none focus:border-[#14A3A3] focus:ring-2 focus:ring-teal-100"/>
          <p className="text-xs text-slate-500">This remark is saved in the request history and audit trail.</p>
        </div>
        <footer className="flex justify-end gap-2 border-t border-[#D7DCE3] bg-[#EEF2F7] px-5 py-4">
          <button type="button" disabled={busy} onClick={() => setReviewTarget(null)} className="rounded-md border border-[#D7DCE3] bg-white px-4 py-2 text-sm font-medium text-[#12304F]">Cancel</button>
          <button type="button" disabled={busy || !reviewRemarks.trim()} onClick={() => performReview(reviewTarget.row, reviewTarget.action, reviewRemarks)} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Saving…" : reviewTarget.action === "send_back" ? "Send back" : "Confirm rejection"}</button>
        </footer>
      </section>
    </div> : null}

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div><h2 className="font-semibold text-[#12304F]">{isHr ? "Approval Inbox" : "My Exceptional Requests"}</h2><p className="text-xs text-slate-500">Requests are isolated to the selected Exceptional cycle.</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => navigate("/exceptional-sheet")} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#12304F]">Appraisal Sheet</button>
          <button onClick={() => navigate(isHr ? "/employee-master?tab=eligibility" : "/employee-master?tab=delegation")} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-[#12304F]">{isHr ? "Eligibility List" : "Delegation"}</button>
        </div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
        <thead className="bg-[#EEF2F7] text-xs uppercase text-slate-500"><tr>{["Request","Type","Cycle","Details","Reason","Status","Action"].map(x => <th key={x} className="px-3 py-3">{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {pager.pageRows.map(row => <React.Fragment key={rowId(row)}><tr>
            <td className="px-3 py-3"><b className="text-[#12304F]">{rowId(row)}</b><span className="mt-1 block text-xs text-slate-500">{row.submitted_by_name || row.created_by || "Tech-Ed"} · {dateText(row.created_at || row.CREATEDTIME)}</span></td>
            <td className="px-3 py-3">{row.request_type || "Exceptional Appraisal"}</td>
            <td className="px-3 py-3 whitespace-normal">{cycle?.name || cycle?.cycle_name || "Exceptional"}</td>
            <td className="max-w-[300px] whitespace-normal px-3 py-3"><b className="text-[#12304F]">{row.employee_name || row.emp_id}</b><span className="ml-2 text-xs text-slate-500">{row.emp_id}</span><span className="mt-1 block text-xs text-slate-600">{row.justification || "—"}</span>{row.effective_date ? <span className="mt-1 block text-xs text-slate-500">Effective {dateText(row.effective_date)}</span> : null}</td>
            <td className="max-w-[220px] whitespace-normal px-3 py-3">{row.request_reason || "—"}</td>
            <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${norm(row.request_status) === "approved" ? "bg-emerald-50 text-emerald-700" : norm(row.request_status) === "rejected" ? "bg-red-50 text-red-700" : norm(row.request_status) === "sent back" ? "bg-amber-50 text-amber-700" : norm(row.request_status) === "withdrawn" ? "bg-slate-100 text-slate-600" : "bg-teal-50 text-teal-700"}`}>{row.request_status}</span><span className="mt-1 block text-xs text-slate-500">{row.approval_step || "—"}</span></td>
            <td className="px-3 py-3"><div className="flex flex-wrap gap-2">{isHr && norm(row.request_status) === "in approval" && row.can_review !== false ? <><button disabled={busy} onClick={() => review(row, "approve")} className="text-xs font-semibold text-emerald-700">Approve</button><button disabled={busy} onClick={() => review(row, "send_back")} className="text-xs font-semibold text-amber-700">Send back</button><button disabled={busy} onClick={() => review(row, "reject")} className="text-xs font-semibold text-red-700">Reject</button></> : null}{isTechEd && norm(row.request_status) === "sent back" ? <><button disabled={busy} onClick={() => resubmit(row)} className="text-xs font-semibold text-[#12304F]">Resubmit</button><button disabled={busy} onClick={() => review(row, "withdraw")} className="text-xs font-semibold text-red-700">Withdraw</button></> : null}{isTechEd && norm(row.request_status) === "in approval" ? <button disabled={busy} onClick={() => review(row, "withdraw")} className="text-xs font-semibold text-red-700">Withdraw</button> : null}<button onClick={() => setHistoryOpen(historyOpen === rowId(row) ? "" : rowId(row))} className="text-xs font-medium text-[#14A3A3]">History</button></div></td>
          </tr>{historyOpen === rowId(row) ? <tr key={rowId(row) + "-history"}><td colSpan="7" className="bg-slate-50 px-4 py-3"><div className="space-y-3">{historyItems(row.history).map((entry, index) => <div key={index} className="flex gap-3 text-xs"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#14A3A3]"/><div className="min-w-0"><p className="font-semibold text-[#12304F]">{entry.action || entry.status || "Updated"} <span className="font-normal text-slate-500">· {entry.status || ""}</span></p><p className="mt-0.5 text-slate-600">{entry.by || "System"} · {entry.at || "Time unavailable"}</p>{entry.remarks ? <p className="mt-1 text-slate-600">{entry.remarks}</p> : null}</div></div>)}{!historyItems(row.history).length ? <p className="text-xs text-slate-500">No history recorded.</p> : null}</div></td></tr> : null}</React.Fragment>)}
          {!requests.length && <tr><td colSpan="7" className="px-4 py-10 text-center text-sm text-slate-500">No Exceptional requests for this cycle yet.</td></tr>}
        </tbody>
      </table><ExceptionalPager pager={pager} label="requests" /></div>
    </section>
  </div>;
}

export function ExceptionalRequestsPage() {
  return <AppShell><ExceptionalRequestsContent /></AppShell>;
}