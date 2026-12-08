import { useState } from "react";
import { Info } from "lucide-react";

import { SheetPage } from "@/routes/sheet";
import { cn } from "@/lib/utils";
import { useAccess } from "@/lib/access-store";
import { useAppraisal } from "@/lib/appraisal-store";
import { useCatalystUser } from "@/lib/catalyst-auth";

import { ExceptionalBonusView } from "./ExceptionalBonusView";
import { ExceptionalAddEmployeeDialog } from "./ExceptionalAddEmployeeDialog";
import { ExceptionalStatusMatrixDrawer } from "./ExceptionalStatusMatrixDrawer";
import { openExceptionalDetail } from "./exceptional-routes";

const TABS = ["Appraisal Sheet", "Consolidated", "PB", "RB"];

// The Appraisal Sheet shown while the Exceptional cycle is selected
// (route /exceptional-sheet). It reuses the shared sheet (search, filters,
// budget bar, grid) and adds the Exceptional-only parts: the Status & Matrix
// drawer, Add Employee for the Tech-ED, and the Consolidated / PB / RB tabs.
export function ExceptionalSheetPage() {
  const { readOnlyCycle, updateCell } = useAppraisal();
  const access = useAccess();
  const catalystUser = useCatalystUser();
  const role = String(access.role || catalystUser?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const isTechEd = role.includes("teched");
  const canAddEmployee = isTechEd && !readOnlyCycle;
  const readOnly = readOnlyCycle || !access.canScreen("appraisalSheet", "edit");

  const [tab, setTab] = useState(TABS[0]);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  return (
    <SheetPage
      disableImport
      gridProps={{ exceptionalMode: true, onEmployeeOpen: openExceptionalDetail }}
      toolbarActions={
        <>
          <button type="button" onClick={() => setMatrixOpen(true)} title="Status and approval matrix reference"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#cbd5e1] bg-white px-3 text-[12px] font-semibold text-[#12304F] hover:bg-[#f1f5f9]">
            <Info className="size-4" /> Status & Matrix
          </button>
          {canAddEmployee && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-[#14A3A3] px-3 text-[12px] font-semibold text-white hover:bg-[#108b8b]"
            >
              + Add Employee
            </button>
          )}
        </>
      }
      renderBody={(grid, { rows }) => (
        <>
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-[#d9dee7] bg-white p-1">
            {TABS.map((name) => (
              <button key={name} type="button" onClick={() => setTab(name)} aria-pressed={tab === name}
                className={cn("rounded px-4 py-2 text-xs font-semibold", tab === name ? "bg-[#12304F] text-white" : "text-[#43536b] hover:bg-[#eef2f7]")}>{name}</button>
            ))}
          </div>
          {tab === "Appraisal Sheet" ? grid : (
            <ExceptionalBonusView rows={rows} tab={tab} onUpdate={updateCell} readOnly={readOnly} onEmployeeOpen={openExceptionalDetail} />
          )}
        </>
      )}
      overlays={
        <>
          <ExceptionalStatusMatrixDrawer open={matrixOpen} onOpenChange={setMatrixOpen} />
          <ExceptionalAddEmployeeDialog open={addOpen} onOpenChange={setAddOpen} />
        </>
      }
    />
  );
}
