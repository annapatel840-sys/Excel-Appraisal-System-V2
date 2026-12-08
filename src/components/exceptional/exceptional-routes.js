import { useEffect, useRef } from "react";

import { setSelectedCycleType } from "@/lib/cycle-type-store";
import { setSelectedEmpId } from "@/lib/selected-employee";

// Exceptional cycle screens and the Annual screen each one stands in for.
export const EXCEPTIONAL_SHEET_PATH = "/exceptional-sheet";
export const EXCEPTIONAL_DETAIL_PATH = "/exceptional-detail";
const SCREEN_PAIRS = [
  ["/sheet", EXCEPTIONAL_SHEET_PATH],
  ["/detail-screen", EXCEPTIONAL_DETAIL_PATH],
];
export const EXCEPTIONAL_PATHS = SCREEN_PAIRS.map(([, exceptional]) => exceptional);

export const isExceptionalPath = (path) => EXCEPTIONAL_PATHS.includes(path);

// The screen to show for `path` when the Exceptional cycle is (or is not)
// selected; null when the screen has no Exceptional counterpart.
export function screenForCycle(path, exceptional) {
  const pair = SCREEN_PAIRS.find(([annual, exc]) => annual === path || exc === path);
  if (!pair) return null;
  return exceptional ? pair[1] : pair[0];
}

function navigate(path) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

// Opens one employee on the Exceptional Detailed Screen.
export function openExceptionalDetail(row) {
  setSelectedEmpId(row.empId);
  navigate(EXCEPTIONAL_DETAIL_PATH);
}

// Keeps the screen and the selected Cycle Type in step:
// - picking Exceptional in the top bar moves Appraisal Sheet / Detailed Screen
//   to the Exceptional screens, and picking any other type moves back;
// - opening an Exceptional screen (link, refresh) selects the Exceptional type;
// - opening an Annual sheet screen while Exceptional is selected shows the
//   Exceptional screen instead.
export function useExceptionalCycleRouting(path, selectedCycleType) {
  const exceptional = selectedCycleType === "Exceptional";

  const previousType = useRef(selectedCycleType);
  useEffect(() => {
    const changed = previousType.current !== selectedCycleType;
    previousType.current = selectedCycleType;
    if (!changed) return;
    const target = screenForCycle(path, exceptional);
    if (target && target !== path) navigate(target);
    // Only a Cycle Type change moves the screen here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCycleType]);

  useEffect(() => {
    if (isExceptionalPath(path)) {
      if (!exceptional) setSelectedCycleType("Exceptional");
      return;
    }
    if (exceptional) {
      const target = screenForCycle(path, true);
      if (target) navigate(target);
    }
    // Only a screen change is handled here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
}
