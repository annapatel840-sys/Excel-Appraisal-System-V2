import { useEffect, useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAppraisal } from "@/lib/appraisal-store";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { showNotice } from "@/lib/show-notice";

// Exceptional cycle only: the Tech-ED picks active employees of their team and
// adds them straight to the active Exceptional cycle's Appraisal Sheet
// (payrollcycleapi "exceptional-employees"). The Eligibility List is not touched.
export function ExceptionalAddEmployeeDialog({ open, onOpenChange }) {
  const { selectedLocation, refreshEmployees } = useAppraisal();
  const currentCycleName = useCurrentCycleName();
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [cycleId, setCycleId] = useState("");

  // Load the candidates each time the dialog opens.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setSelected([]);
    (async () => {
      try {
        const cycleRows = await payrollCycleRequest("cycles", { fresh: true });
        const normalizedLocation = String(selectedLocation || "").trim().toLowerCase();
        const cycle = (Array.isArray(cycleRows) ? cycleRows : []).find((item) => {
          const process = String(item.process || item.cycle_process || item.cycle_type || item.type || item.name || "").toLowerCase();
          const status = String(item.status || item.cycle_status || "").toLowerCase();
          const location = String(item.location || "").trim().toLowerCase();
          const name = String(item.name || item.cycle_name || item.appraisal_cycle_name || "").trim();
          return process.includes("exceptional") &&
            status === "active" &&
            !item.archived && !item.hidden &&
            (!normalizedLocation || ["all", "all locations"].includes(normalizedLocation) || location === normalizedLocation) &&
            (!currentCycleName || !name || name.toLowerCase() === currentCycleName.toLowerCase());
        });
        const foundId = String(cycle?.id || cycle?.ROWID || cycle?.rowid || "");
        if (!foundId) throw new Error("No active Exceptional cycle was found for the selected location.");
        const list = await payrollCycleRequest("exceptional-employees", {
          fresh: true,
          query: { cycleId: foundId },
        });
        if (cancelled) return;
        setCycleId(foundId);
        setCandidates(Array.isArray(list) ? list : []);
      } catch (loadError) {
        if (!cancelled) setError(loadError?.message || "Unable to load employees for this Exceptional cycle.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, selectedLocation, currentCycleName]);

  const addEmployees = async () => {
    if (!cycleId || !selected.length) return;
    setSaving(true);
    setError("");
    try {
      const result = await payrollCycleRequest("exceptional-employees", {
        method: "POST",
        body: { cycleId, employeeIds: selected },
      });
      await refreshEmployees();
      showNotice(result?.message || "Employees added to the Exceptional Appraisal Sheet.");
      onOpenChange(false);
      setSelected([]);
      setSearch("");
    } catch (saveError) {
      setError(saveError?.message || "Unable to add employees to the Exceptional Appraisal Sheet.");
    } finally {
      setSaving(false);
    }
  };

  const visibleCandidates = useMemo(() => {
    const term = search.trim().toLowerCase();
    return candidates.filter((employee) =>
      !term || [employee.empId, employee.name, employee.designation, employee.location]
        .some((value) => String(value || "").toLowerCase().includes(term)),
    );
  }, [candidates, search]);

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next && !saving) {
        onOpenChange(false);
        setError("");
      }
    }}>
      <DialogContent className="flex max-h-[88vh] w-[94vw] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b border-[#e2e8f0] bg-[#12304F] px-5 py-4 text-left text-white">
          <DialogTitle className="text-base font-semibold text-white">Add Employee to Exceptional Appraisal Sheet</DialogTitle>
          <p className="text-xs text-blue-100">{currentCycleName || "Active Exceptional cycle"} · {selectedLocation}</p>
        </DialogHeader>
        <div className="space-y-3 overflow-y-auto p-5">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search employee name, ID or designation"
            className="h-10"
          />
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Select active employees assigned to your Tech-ED team</span>
            <b className="text-[#12304F]">{selected.length} selected</b>
          </div>
          <div className="max-h-[48vh] overflow-auto rounded-md border border-[#d9dee7]">
            {loading ? (
              <p className="p-8 text-center text-sm text-slate-500">Loading active employees…</p>
            ) : visibleCandidates.length ? (
              visibleCandidates.map((employee) => (
                <label key={employee.masterRowId || employee.empId} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-3 text-sm last:border-0 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={selected.includes(employee.empId)}
                    disabled={saving}
                    onChange={(event) => setSelected((previous) =>
                      event.target.checked
                        ? [...previous, employee.empId]
                        : previous.filter((id) => id !== employee.empId)
                    )}
                    className="size-4 accent-[#12304F]"
                  />
                  <span className="min-w-0 flex-1">
                    <b className="text-[#12304F]">{employee.empId} - {employee.name}</b>
                    <span className="mt-0.5 block text-xs text-slate-500">{employee.designation || "—"} · {employee.location || "—"} · DOJ {employee.doj || "—"}</span>
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">{employee.workStatus || employee.status || "Active"}</span>
                </label>
              ))
            ) : (
              <p className="p-8 text-center text-sm text-slate-500">No active employees are available to add for this cycle.</p>
            )}
          </div>
          {error ? <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-[#e2e8f0] bg-slate-50 px-5 py-4">
          <span className="text-xs text-slate-500">Employees are added directly to this cycle's Appraisal Sheet. Eligibility List is not modified.</span>
          <div className="flex gap-2">
            <button type="button" disabled={saving} onClick={() => onOpenChange(false)} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#12304F]">Cancel</button>
            <button type="button" disabled={loading || saving || !selected.length} onClick={addEmployees} className="rounded-md bg-[#14A3A3] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Adding…" : "Add to Appraisal Sheet"}</button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
