/* The Exceptional cycle the Exceptional screens work on.

   The appraisal store learns its cycle only after the employee roster has
   loaded (and right after switching from Annual it still holds the Annual
   cycle, which exceptional-data rejects with 409). The header's cycle pick
   (Appraisal_Cycle_Master for the selected location + Exceptional type) is
   known much earlier, so use it until the store has the Exceptional cycle.
   If the two ever differ the store wins and the screen reloads its data. */

import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { useSelectedCycleType } from "@/lib/cycle-type-store";

const isExceptional = (value) => String(value || "").trim().toLowerCase() === "exceptional";

export function useExceptionalCycleId(storeCycleId, storeCycleType) {
  const [selectedCycleType] = useSelectedCycleType();
  const { info } = useCurrentCycleInfo();
  if (isExceptional(storeCycleType) && storeCycleId) return String(storeCycleId);
  if (!isExceptional(selectedCycleType)) return "";
  return String(info?.id || "");
}
