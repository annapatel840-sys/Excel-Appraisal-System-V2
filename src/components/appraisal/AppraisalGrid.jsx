import {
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
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  Pencil,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { buildInfo, FeedbackTab } from "./DetailSidePanel";
import { PANEL_CSS } from "./detailPanelCss";
import { loadRules } from "@/lib/detail-highlight-rules";
import { ColumnFilter } from "./ColumnFilter";
import { ColumnOrderMenu } from "./ColumnOrderMenu";
import {
  mergeColumnOrder,
  moveColumn,
  useSharedColumnOrder,
} from "@/lib/sheet-column-order";
import { useViewAs } from "@/lib/view-as-store";
import { getSelectedEmpId, setSelectedEmpId } from "@/lib/selected-employee";
import { TypingHistoryPopup } from "./TypingHistoryPopup";
import {
  COLUMNS,
  MANAGER_RATING_LABELS,
  formatValue,
  defaultInstallment,
} from "@/lib/appraisal-data";
import { useAppraisal } from "@/lib/appraisal-store";
import { fetchAppraisalRoster } from "@/lib/employee-roster";
import { fetchDelegationAssigneeOptions } from "@/lib/employee-master-data";
import { useAccess } from "@/lib/access-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { useCurrentCycleName } from "@/lib/current-cycle";
import {
  buildFeedbackEntries,
  cycleKey,
  useEmployeeFeedback,
} from "@/lib/employee-feedback";
import { useColumnResize } from "@/lib/use-column-resize";
import { money as formatMoney, plainNumberText } from "@/lib/currency-format";
import {
  loadDesignationRules,
  newTitleChoices,
} from "@/lib/designation-master-api";
import { cycleNameWithoutLocation } from "@/lib/cycle-name";
import {
  isAllLocations,
  locationOfRow,
  useSelectedLocation,
} from "@/lib/location-store";
// ============================================================
// API
// ============================================================

const APPRAISAL_HISTORY_API_URL = catalystFunctionUrl("appraisalhistoryapi");
const CURRENT_APPRAISAL_YEAR = "Apr-26"; // fallback while cycle master is loading

const APPRAISAL_FONT = '"Inter", "Segoe UI", Arial, sans-serif';
// NOTE: the table / grid used to use the earlier font (Arial / Inter look).
// It now uses Inter, the same font as the reference HTML. Inter is still used
// by the right-hand feedback panel (PANEL_FONT) below.
const TABLE_FONT = 'Inter, "Segoe UI", Arial, sans-serif';
// Right feedback panel: Inter only.
const PANEL_FONT = '"Inter", "Segoe UI", system-ui, sans-serif';

// ============================================================
// GRID SETTINGS
// ============================================================

const PAGE_SIZE = 20;
const CELL_MIN_HEIGHT = 32;
const HEADER_HEIGHT = 46;
const FOOTER_HEIGHT = 36;
const SELECT_WIDTH = 34;

const MIN_WIDTH = 60;
const MAX_WIDTH = 260;

// Right panel sizes
const PANEL_WIDTH = 320;
const PANEL_STEP = 40; // each − / + click
const PANEL_MIN_WIDTH = 280;
const PANEL_MAX_WIDTH = 720;

// PB / RB lower than the "to be Paid" amounts (last annual cycle) are allowed
// and saved, but the cell turns red, and the message shows while the cursor is
// in that cell.
const PAY_FLOOR_FIELDS = {
  allocatedPBAmount: { floorKey: "pbToBePaid", floorLabel: "PB to be Paid" },
  newRB: { floorKey: "rbToBePaid", floorLabel: "RB to be Paid" },
};

// Message for a PB / RB value below its floor, or "" when it is not below.
// A blank / 0 cell that nobody has edited is not flagged.
const payFloorMessage = (row, colKey, raw, edited = false) => {
  const payFloor = PAY_FLOOR_FIELDS[colKey];
  if (!payFloor) return "";
  const floor = Number(row[payFloor.floorKey]) || 0;
  if (!(floor > 0) || !isValidNumericInput(raw)) return "";
  const entered = raw === "" ? 0 : Number(numericValue(raw)) || 0;
  const stored = Number(row[colKey]) || 0;
  const touched = edited || entered !== stored || entered > 0;
  return touched && entered < floor
    ? `Below ${payFloor.floorLabel} (${formatHistoryNumber(floor)})`
    : "";
};

// Number cells that show the small history pop-up while you type in them,
// and the history metric each one highlights in that pop-up.
// TEMPORARILY DISABLED: the list is emptied so the pop-up never opens.
// The original entries are kept below; put them back to turn it on again.
const TYPING_POPUP_FIELDS = {
  // hikeAmount: "hikeAmount",
  // hikePct: "hikeAmount",
  // allocatedPBAmount: "performanceBonus",
  // newRB: "retentionBonus",
  // targetPBNextYear: "targetPB",
};

const WIDTHS = {
  empId: 84,
  name: 190, // combined Employee column (id - name on top, designation below)
  sourceOfHire: 130,
  location: 120,
  designation: 150,
  reportingManager: 125,
  compManager: 125,
  appraiserTechED: 130,
  wissenExperience: 100,
  totalExperience: 96,
  lastAppraisalDate: 140,
  prevAppraisalCycle: 190,
  previousAppraisalTotalCtcWithRewards: 170,
  setTargetCriteria: 190,
  managerRating: 210,
  managerFeedback: 140,
  interviewCount: 86,
  rrPercent: 76,
  grossMargin: 90,
  rbToBePaid: 108,
  monthRB: 78,
  pbToBePaid: 108,
  monthPB: 78,
  currentAnnualBasePay: 132,
  targetPBAllocatedForMay: 140,
  allocatedPBAmount: 120,
  pbInstallment: 84,
  newPBToBeOffered: 128,
  newPBInstallment: 84,
  totalOfPB: 110,
  newRB: 120,
  totalBonus: 110,
  hikeAmount: 118,
  hikePct: 84,
  totalCTCWithRewards: 132,
  totalBonusHikeAmount: 138,
  totalBonusHikePct: 104,
  totalRewardsHikeAmount: 144,
  totalRewardsHikePct: 108,
  newBaseSalary: 132,
  targetPBNextYear: 136,
  eligibleForPromotion: 110,
  newTitle: 150,
  atRisk: 140,
};

// Used for lookups (sorting, grouping, bulk edit ...) — still has every column.
const GRID_COLUMNS = COLUMNS;

// empId is merged into the "name" column, so it is not drawn separately.
const FROZEN_KEYS = new Set(["name"]);
// UI only: columns listed here are never drawn and are not offered in the
// More panel (Show / Wrap). Empty now: Source of Hire is shown again.
const UI_HIDDEN_KEYS = new Set();

// These columns sit straight after "Gross Margin", in this order. Everything
// else keeps its existing order (before Gross Margin / after Hike%).
const AFTER_GROSS_MARGIN_ORDER = [
  "previousAppraisalTotalCtcWithRewards", // Previous Total Rewards
  "currentAnnualBasePay",
  "hikeAmount",
  "hikePct",
  "newBaseSalary",
  "pbToBePaid", // PB to be Paid this FY
  "monthPB",
  "targetPBAllocatedForMay", // Target PB Set Last Year
  "setTargetCriteria", // Target Criteria Set
  "allocatedPBAmount", // PB for This Year
  "pbInstallment",
  "rbToBePaid", // RB to be Paid this FY
  "monthRB",
  "newRB", // RB for This Year
];

const DEFAULT_COLUMN_ORDER = (() => {
  const keys = COLUMNS.map((column) => column.key).filter(
    (key) => key !== "empId" && !FROZEN_KEYS.has(key),
  );
  const moved = new Set(AFTER_GROSS_MARGIN_ORDER);
  const gross = keys.indexOf("grossMargin");
  const head = (gross >= 0 ? keys.slice(0, gross + 1) : keys).filter(
    (key) => !moved.has(key),
  );
  const tail = (gross >= 0 ? keys.slice(gross + 1) : []).filter(
    (key) => !moved.has(key),
  );
  const order = [
    "name",
    "designation",
    ...head,
    ...(gross >= 0 ? AFTER_GROSS_MARGIN_ORDER : []),
    ...tail,
  ].filter((key, index, list) => list.indexOf(key) === index);
  // Client Rating sits straight after Manager Rating. "Last Appraisal" is
  // second to last and "Source of Hire" is followed by "Location" as the last columns.
  const rest = order.filter(
    (key) =>
      ![
        "clientRating",
        "lastAppraisalDate",
        "sourceOfHire",
        "location",
        "prevAppraisalCycle",
      ].includes(key),
  );
  const ratingAt = rest.indexOf("managerRating");
  rest.splice(ratingAt >= 0 ? ratingAt + 1 : rest.length, 0, "clientRating");
  // "Previous Appraisal Cycle" is always the very last column.
  rest.push(
    "lastAppraisalDate",
    "sourceOfHire",
    "location",
    "prevAppraisalCycle",
  );
  return rest;
})();

// Columns that should NOT show the filter / group menu in the header
const NO_FILTER_COLUMNS = new Set();

// Columns that get a sum in the sticky Total row
const SUM_COLUMN_KEYS = new Set([
  "rbToBePaid",
  "pbToBePaid",
  "currentAnnualBasePay",
  "newBaseSalary",
  "hikeAmount",
  "newRB",
  "targetPBAllocatedForMay",
  "allocatedPBAmount",
  "newPBToBeOffered",
  "totalOfPB",
  "totalBonus",
  "totalBonusHikeAmount",
  "targetPBNextYear",
  "totalCTCWithRewards",
  "previousAppraisalTotalCtcWithRewards",
  "totalRewardsHikeAmount",
]);

// Two "Total ... Hike Amount" columns show their % underneath the amount, in
// ONE column ("Amount / %"), like the reference HTML. The % columns still exist
// in COLUMNS (export, calculations); they are just not drawn as a separate column.
const MERGED_PCT = {
  totalBonusHikeAmount: "totalBonusHikePct",
  totalRewardsHikeAmount: "totalRewardsHikePct",
};
const MERGED_PCT_KEYS = new Set(Object.values(MERGED_PCT));
const MERGED_LABELS = {
  totalBonusHikeAmount: "Total Bonus Hike Amount / %",
  totalRewardsHikeAmount: "Total Rewards Hike Amount / %",
};

const GRID_STYLES = `
.appraisal-side, .appraisal-side * { font-family: "Inter", "Segoe UI", system-ui, sans-serif !important; }
@keyframes appraisalCellBlink {
  0%, 100% { box-shadow: 0 0 0 0 rgba(201,164,0,0); }
  50% { box-shadow: 0 0 0 3px rgba(201,164,0,.55); }
}
/* Selected row: a grey border around the whole row. It is drawn inside each
   cell (inset shadows) so sticky / frozen cells cannot hide it. */
.appraisal-sel > td {
  box-shadow: inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important;
}
.appraisal-sel > td:first-child {
  box-shadow: inset 5px 0 0 #102a43, inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important;
}
.appraisal-sel > td:last-child {
  box-shadow: inset -2px 0 0 #102a43, inset 0 2px 0 #102a43, inset 0 -2px 0 #102a43 !important;
}
.appraisal-cell-blink { animation: appraisalCellBlink .5s ease-in-out 3; }

/* Row density: Compact (More tab). !important is needed because the cells
   carry inline min-height styles that would otherwise win. */
.appraisal-compact tbody tr {
  min-height: 0 !important;
}
.appraisal-compact tbody td {
  height: 28px !important;
  min-height: 28px !important;
}
.appraisal-compact tbody td div,
.appraisal-compact tbody td button {
  min-height: 0 !important;
  padding-top: 1px !important;
  padding-bottom: 1px !important;
}
.appraisal-compact tbody td input:not([type="checkbox"]),
.appraisal-compact tbody td select {
  height: 22px !important;
}
.appraisal-compact tbody td textarea {
  min-height: 22px !important;
  padding-top: 2px !important;
  padding-bottom: 2px !important;
}
`;

// ============================================================
// LOCAL STORAGE HELPERS (My notes + My view)
// ============================================================

const VIEW_KEY = "appraisal.gridView";
const NOTES_KEY = "appraisal.myNotes";
const WIDTH_KEY = "appraisal.columnWidths";
const NOTE_DRAFT_KEY = "appraisal.noteDraft";

const readStore = (key, fallback) => {
  try {
    const raw = window.localStorage.getItem(key);

    return raw === null ? fallback : JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
};

const writeStore = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // storage unavailable — ignore
  }
};

// ============================================================
// HELPERS
// ============================================================

// Amounts that are whole rupees only: no "." can be typed and a pasted
// decimal is rounded on save (test case AS-20 for Hike Amount; RB / PB for
// this year and Target PB for next year follow the same rule).
const WHOLE_NUMBER_FIELDS = new Set([
  "hikeAmount",
  "newRB",
  "allocatedPBAmount",
  "targetPBNextYear",
]);

const isNumericType = (type) =>
  type === "currency" ||
  type === "number" ||
  type === "decimal" ||
  type === "percent";

// Columns worth grouping into sections when sorted (limited distinct values).
const isCategoricalColumn = (column) =>
  !column.computed && (column.type === "enum" || column.type === "text");

const getWidth = (column) =>
  Math.min(
    MAX_WIDTH,
    Math.max(
      MIN_WIDTH,
      WIDTHS[column.key] !== undefined
        ? WIDTHS[column.key]
        : column.width !== undefined
          ? column.width
          : 100,
    ),
  );

const numericValue = (value) => {
  if (value === "" || value === null || value === undefined) {
    return "";
  }

  const normalized = typeof value === "string" ? plainNumberText(value) : value;
  const n = Number(normalized);

  return Number.isFinite(n) ? n : 0;
};

// Valid: 20000, 20,000, 1,234.50, -500, .5  (empty is allowed = clearing the cell)
const isValidNumericInput = (value) => {
  if (value === "" || value === null || value === undefined) return true;
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plainNumberText(value));
};

const formatEditableNumeric = (value, type) => {
  if (value === "" || value === null || value === undefined) return "";
  const number = Number(
    typeof value === "string" ? plainNumberText(value) : value,
  );
  if (!Number.isFinite(number)) return String(value);
  if (type === "decimal") {
    return formatMoney(number, { decimals: 2 });
  }
  if (type === "currency" || type === "number") {
    return formatMoney(number, { maxDecimals: 10 });
  }
  return String(value);
};

// Editable (input) columns = green family, so it is clear which columns can be
// typed in. Everything else is banded white / grey. The frozen Employee column
// has its own tint. Edited cells are peach (see draftClass).
const cellBackground = ({ kind, rowIndex, flash }) => {
  if (flash) {
    return "bg-[#ffe08a]";
  }

  // Row hover colour removed on purpose (was group-hover:bg-[#dde8f6] / #c4e7d2).
  // Selected row has no fill colour any more (only the outline border).
  if (kind === "input") {
    return rowIndex % 2 === 0 ? "bg-[#e1f4e9]" : "bg-[#cfebda]";
  }

  return rowIndex % 2 === 0 ? "bg-white" : "bg-[#e8edf4]";
};

// ============================================================
// HISTORY HELPERS
// ============================================================

const formatHistoryNumber = (value) => {
  if (value === null || value === undefined || value === "") {
    return "0";
  }

  const n = Number(value);

  if (!Number.isFinite(n)) {
    return "0";
  }

  return formatMoney(Math.round(n));
};

// "new" only means there is no earlier cycle to compare with (the oldest row).
// With zeroBaseAsPct (history tables) an earlier value of 0 shows a percentage
// (+100.00%) instead of "new".
const computeHistoryChange = (currentValue, previousValue, zeroBaseAsPct = false) => {
  if (previousValue === undefined) {
    return { label: "new", tone: "neutral" };
  }

  const current = Number(currentValue) || 0;
  const previous = Number(previousValue) || 0;

  if (previous === 0) {
    if (current === 0) return { label: "0.00%", tone: "neutral" };
    if (zeroBaseAsPct) {
      return current > 0
        ? { label: "+100.00%", tone: "up" }
        : { label: "-100.00%", tone: "down" };
    }
    return { label: "new", tone: "neutral" };
  }

  const change = ((current - previous) / previous) * 100;
  const sign = change > 0 ? "+" : "";

  return {
    label: `${sign}${change.toFixed(2)}%`,
    tone: change > 0 ? "up" : change < 0 ? "down" : "neutral",
  };
};

// ============================================================
// RIGHT PANEL CONFIG
// HR login      -> Feedback + More
// Tech Ed login -> Feedback + Request + More
// ============================================================

const PANEL_TABS = [
  ["info", "Info"],
  ["feedback", "Feedback"],
  ["request", "Request"],
  ["more", "Config"],
];

const PANEL_SUBS = {
  feedback: [
    ["manager", "Manager"],
    ["client", "Client"],
    ["other", "Other"],
  ],
};

const REQUEST_FIELDS = [
  ["appraiserTechED", "Appraiser Tech-ED"],
  ["compManager", "Comp Manager"],
];

// ============================================================
// FIELD -> HISTORY COLUMN KEYS TO FLASH ON EDIT
// ============================================================

const HISTORY_FLASH_FIELDS = {
  currentAnnualBasePay: ["basePay", "newBasePay", "newCTC"],
  targetPBAllocatedForMay: ["performanceBonus", "totalBonus", "newCTC"],
  eligibleForPromotion: ["newCTC"],
  allocatedPBAmount: ["performanceBonus", "totalBonus", "newCTC"],
  newPBToBeOffered: ["performanceBonus", "totalBonus", "newCTC"],
  newRB: ["retentionBonus", "totalBonus", "newCTC"],
  hikeAmount: ["hikeAmount", "newCTC", "newBasePay"],
  hikePct: ["hikeAmount", "newCTC", "newBasePay"],
  targetPBNextYear: ["targetPB"],
};

// ============================================================
// FIELD -> YEAR-OVER-YEAR TOAST CONFIG
// ============================================================

const YOY_FIELDS = {
  hikeAmount: {
    label: "Hike Amount",
    current: (row) => Number(row.hikeAmount) || 0,
    prior: (record) => record.hikeAmount,
  },
  hikePct: {
    label: "Hike Amount",
    current: (row) => Number(row.hikeAmount) || 0,
    prior: (record) => record.hikeAmount,
  },
  newRB: {
    label: "Retention Bonus",
    current: (row) => Number(row.newRB) || 0,
    prior: (record) => record.retentionBonus,
  },
  allocatedPBAmount: {
    label: "Perf. Bonus",
    current: (row) =>
      (Number(row.allocatedPBAmount) || 0) +
      (Number(row.newPBToBeOffered) || 0),
    prior: (record) => record.performanceBonus,
  },
  newPBToBeOffered: {
    label: "Perf. Bonus",
    current: (row) =>
      (Number(row.allocatedPBAmount) || 0) +
      (Number(row.newPBToBeOffered) || 0),
    prior: (record) => record.performanceBonus,
  },
  targetPBNextYear: {
    label: "Target PB",
    current: (row) => Number(row.targetPBNextYear) || 0,
    prior: (record) => record.targetPB,
  },
};

// ============================================================
// BOTTOM HISTORY PANEL METRIC COLUMNS
// ============================================================

const HISTORY_METRIC_COLUMNS = [
  { key: "basePay", label: "Current Base Pay", formula: "(A)" },
  { key: "joiningBonus", label: "Joining Bonus", formula: "(B)" },
  { key: "performanceBonus", label: "Performance Bonus", formula: "(C)" },
  { key: "retentionBonus", label: "Retention Bonus", formula: "(D)" },
  { key: "totalBonus", label: "Total Bonus", formula: "(B+C+D)" },
  {
    key: "hikeAmount",
    label: "Hike Amount",
    note: "(On Current Base Pay)",
    formula: "(E)",
  },
  { key: "newCTC", label: "Total CTC with Rewards", formula: "(A+B+C+D+E)" },
  { key: "targetPB", label: "Target PB", formula: "" },
  { key: "newBasePay", label: "New Base Pay", formula: "(A+E)" },
];

// Column order of the bottom History panel (Hike Amount sits before Total Bonus).
const HISTORY_PANEL_ORDER = [
  "basePay",
  "joiningBonus",
  "performanceBonus",
  "retentionBonus",
  "hikeAmount",
  "totalBonus",
  "newCTC",
  "targetPB",
  "newBasePay",
];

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

// History metric -> Appraisal grid field whose access limit applies to it.
const HISTORY_METRIC_FIELD = {
  basePay: "currentAnnualBasePay",
  performanceBonus: "allocatedPBAmount",
  retentionBonus: "newRB",
  totalBonus: "totalBonus",
  hikeAmount: "hikeAmount",
  newCTC: "totalCTCWithRewards",
  targetPB: "targetPBNextYear",
  newBasePay: "newBaseSalary",
};

// ============================================================
// HISTORY RECORD NORMALIZER
// ============================================================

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

const normalizeCycleKey = (value) =>
  cycleNameWithoutLocation(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const normalizeHistoryRecordRaw = (record) => {
  // Payroll_Data uses fy_year/current_annual_base_pay/total_CTC_with_rewards;
  // older history rows may instead use appraisal_year/base_pay/new_ctc.
  const basePay =
    Number(record?.base_pay ?? record?.current_annual_base_pay) || 0;
  const hikeAmount = Number(record?.hike_amount) || 0;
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
    allocatedPB: Number(record?.allocated_pb) || 0,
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
                (Number(record?.new_base_pay) || basePay + hikeAmount) -
                (Number(record?.performance_bonus) || 0) -
                (Number(record?.joining_bonus) || 0),
            ),
    totalPB: Number(record?.total_pb ?? record?.performance_bonus) || 0,
    totalBonus: Number(record?.total_bonus) || 0,
    hikeAmount,
    hikePct: Number(record?.hike_pct) || 0,
    promotion: textOrDash(record?.promotion),
    title: textOrDash(record?.title ?? record?.new_title ?? record?.newTitle),
    designation: textOrDash(
      record?.designation ?? record?.title ?? record?.new_title ?? record?.newTitle,
    ),
    rating: textOrDash(record?.rating),
    feedback: textOrDash(record?.manager_rating),
    targetPB:
      Number(
        record?.target_performance_bonus ?? record?.target_performance_agreed,
      ) || 0,
    newCTC: Number(record?.new_ctc ?? record?.total_CTC_with_rewards) || 0,
    newBasePay: Number(record?.new_base_pay) || basePay + hikeAmount,
  };
};

// Total Bonus is Joining + Performance + Retention (B+C+D), exactly as its column header says.
// A saved total_bonus can be missing or 0 on an Exceptional row, so it is never used on its own.
const normalizeHistoryRecord = (record) => {
  const item = normalizeHistoryRecordRaw(record);
  return {
    ...item,
    totalBonus:
      (item.joiningBonus || 0) + (item.performanceBonus || 0) + (item.retentionBonus || 0),
  };
};

const emptyHistoryRecord = (year) => ({
  cycleName: year,
  year,
  basePay: 0,
  joiningBonus: 0,
  allocatedPB: 0,
  performanceBonus: 0,
  retentionBonus: 0,
  totalPB: 0,
  totalBonus: 0,
  hikeAmount: 0,
  hikePct: 0,
  promotion: "—",
  title: "—",
  designation: "—",
  rating: "—",
  feedback: "—",
  targetPB: 0,
  newCTC: 0,
  newBasePay: 0,
});

const yearNumberFromCycle = (cycleName) => {
  const match = String(cycleName || "").match(/(\d{2,4})$/);
  if (!match) return null;
  return match[1].length === 2 ? `20${match[1]}` : match[1];
};

const isCurrentYearRecord = (
  record,
  currentCycleName = CURRENT_APPRAISAL_YEAR,
) => {
  const cycleKey = normalizeCycleKey(record?.cycleName);
  const currentCycleKey = normalizeCycleKey(currentCycleName);
  if (cycleKey && currentCycleKey && cycleKey === currentCycleKey) return true;

  // Legacy records without a cycle lookup name use the year as a fallback.
  if (record?.cycleName && cycleKey && currentCycleKey) return false;
  const year = String(record?.year ?? "").trim();
  const currentYear = yearNumberFromCycle(currentCycleName);
  if (year === currentYear) return true;
  const fiscal = year.match(/(\d{4})\s*[-/–]\s*(\d{2,4})/);
  if (fiscal) {
    const endYear = fiscal[2].length === 2 ? `20${fiscal[2]}` : fiscal[2];
    return endYear === currentYear;
  }
  return normalizeCycleKey(year) === currentCycleKey;
};

// ============================================================
// APPLY LIVE SHEET VALUES TO CURRENT-YEAR HISTORY
// ============================================================

const applyCurrentYearSheetValues = (
  historyRecord,
  row,
  currentCycleName = CURRENT_APPRAISAL_YEAR,
) => {
  if (!row || !isCurrentYearRecord(historyRecord, currentCycleName)) {
    return historyRecord;
  }

  const allocatedPBAmount = Number(row.allocatedPBAmount) || 0;
  const newPBToBeOffered = Number(row.newPBToBeOffered) || 0;
  const newRB = Number(row.newRB) || 0;
  const currentAnnualBasePay = Number(row.currentAnnualBasePay) || 0;
  const hikeAmount = Number(row.hikeAmount) || 0;
  const targetPBNextYear = Number(row.targetPBNextYear) || 0;

  const totalPB = allocatedPBAmount + newPBToBeOffered;
  const totalBonus = totalPB + newRB;
  const newBaseSalary = currentAnnualBasePay + hikeAmount;

  return {
    ...historyRecord,
    basePay: currentAnnualBasePay,
    allocatedPB: allocatedPBAmount,
    performanceBonus: totalPB,
    retentionBonus: newRB,
    joiningBonus: historyRecord.joiningBonus || 0,
    totalPB,
    totalBonus,
    hikeAmount,
    hikePct: Number(row.hikePct) || 0,
    promotion: textOrDash(row.eligibleForPromotion),
    title: textOrDash(row.newTitle),
    designation:
      String(row.eligibleForPromotion || "").toLowerCase() === "yes" && row.newTitle
        ? String(row.newTitle)
        : row.designation
          ? String(row.designation)
          : "—",
    targetPB: targetPBNextYear,
    newCTC: newBaseSalary + totalBonus,
    newBasePay: newBaseSalary,
  };
};

// Current cycle row (always first, always live) + older cycles from the API.
const buildHistoryView = (
  records,
  row,
  currentCycleName = CURRENT_APPRAISAL_YEAR,
  // Exceptional sheet only: when the row carries no Current Base Pay, take the previous
  // cycle's New Base Pay from the history itself.
  fallbackToLastNewBase = false,
) => {
  if (!row) {
    return [];
  }

  const currentRecord =
    records.find((record) => isCurrentYearRecord(record, currentCycleName)) ||
    emptyHistoryRecord(currentCycleName);

  // CHANGED: hide the legacy duplicate row labelled with the hardcoded
  // CURRENT_APPRAISAL_YEAR ("Apr-26") when the real current cycle has a
  // different name (e.g. "Annual 2026").
  const legacyCycleKey = normalizeCycleKey(CURRENT_APPRAISAL_YEAR);
  const currentCycleKey = normalizeCycleKey(currentCycleName);

  const olderRecords = records.filter(
    (record) =>
      !isCurrentYearRecord(record, currentCycleName) &&
      !(
        legacyCycleKey !== currentCycleKey &&
        normalizeCycleKey(record.cycleName) === legacyCycleKey
      ),
  );

  // After an exception cycle (newer than the last normal cycle) the Current
  // Base Pay is that exception's New Base Pay. Shown here even when the sheet
  // still holds the previous cycle's value. No exception: row is untouched.
  const lastNormalAt = olderRecords.findIndex((r) => !isExceptionRecord(r));
  const newerExceptions = olderRecords
    .slice(0, lastNormalAt < 0 ? olderRecords.length : lastNormalAt)
    .filter(isExceptionRecord);
  const exceptionBase = Number(newerExceptions[0]?.newBasePay) || 0;
  const lastNewBase =
    fallbackToLastNewBase && !(Number(row.currentAnnualBasePay) > 0)
      ? Number(olderRecords[0]?.newBasePay) || 0
      : 0;
  const viewRow =
    exceptionBase > 0 && Number(row.currentAnnualBasePay) !== exceptionBase
      ? { ...row, currentAnnualBasePay: exceptionBase }
      : lastNewBase > 0
        ? { ...row, currentAnnualBasePay: lastNewBase }
        : row;

  return [
    {
      ...applyCurrentYearSheetValues(currentRecord, viewRow, currentCycleName),
      // Always display the selected employee's location-qualified current
      // cycle label, even when the matched source payroll row is global.
      cycleName: currentCycleName,
    },
    ...olderRecords,
  ];
};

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

// ============================================================
// SMALL PANEL UI PIECES
// ============================================================

function PanelCard({ title, children }) {
  return (
    <div className="mt-2 rounded-[10px] border border-[#e5e7eb] px-3 py-2.5">
      {title && (
        <h4 className="mb-1.5 text-[10.5px] font-extrabold capitalize tracking-[.04em] text-[#6b7280]">
          {title}
        </h4>
      )}
      {children}
    </div>
  );
}

function PanelChip({ tone, children }) {
  return (
    <span
      className={cn(
        "mr-1 mt-[3px] inline-block rounded border px-1.5 py-px text-[11px]",
        tone === "good"
          ? "border-[#b7e4c7] bg-[#ecfdf3] font-bold text-[#166534]"
          : tone === "now"
            ? "border-[#d1d5db] bg-[#eef0f3] font-bold text-[#111827]"
            : "border-[#e5e7eb] bg-[#f7f8fa]",
      )}
    >
      {children}
    </span>
  );
}

function PanelInfo({ children, tone }) {
  return (
    <div
      className={cn(
        "mt-2 rounded-lg border px-2.5 py-1.5 text-[12px]",
        tone === "good"
          ? "border-[#b7e4c7] bg-[#ecfdf3] text-[#166534]"
          : "border-[#e5e7eb] bg-[#f7f8fa]",
      )}
    >
      {children}
    </div>
  );
}

// ============================================================
// MY NOTES POPOVER (saved in this browser only)
// ============================================================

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

export function NotesPopover({ contextLabel }) {
  const [notes, setNotes] = useState(() => readStore(NOTES_KEY, []));
  const [text, setText] = useState(() => readStore(NOTE_DRAFT_KEY, ""));
  const [tie, setTie] = useState(true);
  const [justSaved, setJustSaved] = useState(false);
  const canSave = text.trim().length > 0;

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

  const saveNote = () => {
    const trimmed = text.trim();

    if (!trimmed) {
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

  const deleteNote = (id) => {
    const next = notes.filter((note) => note.id !== id);

    setNotes(next);
    writeStore(NOTES_KEY, next);
  };

  return (
    <div
      className="absolute right-0 top-full z-[300] mt-1.5 w-[380px] rounded-xl border border-[#e5e7eb] bg-white px-3.5 py-3 text-[12.5px] text-[#111827] shadow-[0_8px_24px_rgba(17,24,39,.14)]"
      style={{ fontFamily: APPRAISAL_FONT }}
    >
      <h4 className="mb-1.5 flex items-center justify-between text-[13px] font-extrabold text-[#102a43]">
        My notes
        <span className="text-[11px] font-semibold text-[#6b7280]">
          Saved in this browser only · not shared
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
        className="min-h-[90px] w-full resize-y rounded-md border border-[#d1d5db] p-2 text-[12.5px] outline-none focus:border-[#102a43]"
      />

      <label className="mt-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-[#374151]">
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
          className={cn(
            "mr-auto text-[11px] font-semibold",
            justSaved ? "text-[#166534]" : "text-[#6b7280]",
          )}
        >
          {justSaved
            ? "✓ Note saved"
            : canSave
              ? "Draft kept · Ctrl+Enter to save"
              : ""}
        </span>

        <button
          type="button"
          onClick={clearDraft}
          disabled={!canSave}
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
          Save note
        </button>
      </div>

      <div className="mt-2 max-h-[260px] overflow-auto">
        {notes.length === 0 ? (
          <div className="py-2 text-[12px] text-[#6b7280]">
            No saved notes yet.
          </div>
        ) : (
          [...notes].reverse().map((note) => (
            <div
              key={note.id}
              className="border-b border-[#f0f1f3] py-2 text-[12px] last:border-b-0"
            >
              <button
                type="button"
                onClick={() => deleteNote(note.id)}
                className="float-right rounded-md border border-[#d1d5db] bg-white px-1.5 text-[11px]"
              >
                Delete
              </button>

              <b className="text-[#1559a6]">{note.at}</b>

              {note.ctx && (
                <span className="mt-px block text-[11px] text-[#6b7280]">
                  About: <b>{note.ctx}</b>
                </span>
              )}

              <p className="mt-0.5 whitespace-pre-wrap text-[#374151]">
                {note.text}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================
// EMPLOYEE RIGHT PANEL (opens when an employee name is clicked)
//   HR login      -> Feedback + More
//   Tech Ed login -> Feedback + Request + More
// ============================================================

const FIELD_CLASS =
  "h-8 w-full rounded-md border border-[#cbd5e1] bg-white px-2 text-[11.5px] outline-none focus:border-[#102a43]";

function EmployeePanel({
  employee,
  team,
  history,
  showRequest,
  canDelegate = true,
  onRequest,
  onClose,
  view,
  currentCycleName,
}) {
  const feedbackData = useEmployeeFeedback(employee.empId);
  const [tab, setTab] = useState("info");
  const [subs, setSubs] = useState({ feedback: "manager" });
  const [width, setWidth] = useState(PANEL_WIDTH);
  const [dragging, setDragging] = useState(false);

  // request form
  const [reqField, setReqField] = useState("appraiserTechED");
  const [reqPerson, setReqPerson] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [screenNote, setScreenNote] = useState("");
  const [reqSent, setReqSent] = useState("");
  const [delegationRoster, setDelegationRoster] = useState({
    techEd: [],
    compManagers: [],
  });
  useEffect(() => {
    let cancelled = false;
    fetchDelegationAssigneeOptions()
      .then((options) => {
        if (!cancelled) setDelegationRoster(options);
      })
      .catch((error) => {
        console.error("Failed to load delegation assignee options:", error);
        if (!cancelled) setDelegationRoster({ techEd: [], compManagers: [] });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // new employee selected -> clear the form
  useEffect(() => {
    setReqPerson("");
    setReqReason("");
    setScreenNote("");
    setReqSent("");
  }, [employee.id]);

  const activeTab = tab === "request" && !showRequest ? "feedback" : tab;

  const panelTabs = PANEL_TABS.filter(
    ([key]) => key !== "request" || showRequest,
  );

  const subList = activeTab === "feedback" ? [] : PANEL_SUBS[activeTab] || [];
  const sub = subs[activeTab];

  const panelWidth = width;

  const currentAssignee = String(employee?.[reqField] ?? "").trim();

  const requestPeople = useMemo(() => {
    const options =
      reqField === "appraiserTechED"
        ? delegationRoster.techEd
        : delegationRoster.compManagers;
    const current = String(currentAssignee ?? "")
      .trim()
      .toLowerCase()
      .split(" - ")[0];

    return (Array.isArray(options) ? options : [])
      .filter(
        (person) =>
          String(person.empId ?? "")
            .trim()
            .toLowerCase() !== current,
      )
      .filter((person) => person.empId && person.label);
  }, [delegationRoster, reqField, currentAssignee]);
  const sendDelegation = () => {
    if (!reqPerson || !reqReason.trim()) {
      return;
    }

    const label = REQUEST_FIELDS.find(([key]) => key === reqField)?.[1];

    onRequest?.({
      type: "delegation",
      employee,
      field: reqField,
      oldId: currentAssignee,
      newId: reqPerson,
      reason: reqReason.trim(),
      at: Date.now(),
    });

    setReqSent(`${label} change to ${reqPerson} sent to HR for approval.`);
    setReqPerson("");
    setReqReason("");
  };

  const sendScreen = () => {
    onRequest?.({
      type: "screen",
      employee,
      reason: screenNote.trim(),
      at: Date.now(),
    });

    setReqSent("Screen request sent.");
    setScreenNote("");
  };

  // ---------- drag the left edge to resize ----------
  const startResize = useCallback(
    (event) => {
      event.preventDefault();

      const startX = event.clientX;
      const startWidth = panelWidth;

      setDragging(true);

      const handleMove = (moveEvent) => {
        const next = Math.max(
          PANEL_MIN_WIDTH,
          Math.min(PANEL_MAX_WIDTH, startWidth + (startX - moveEvent.clientX)),
        );

        setWidth(next);
      };

      const handleUp = () => {
        setDragging(false);
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
    },
    [panelWidth],
  );

  // ---------- header line ----------
  const headerParts = [
    employee.empId,
    employee.designation,
    employee.band,
    employee.totalExperience !== undefined &&
    employee.totalExperience !== null &&
    employee.totalExperience !== ""
      ? `${employee.totalExperience} yrs${
          employee.wissenExperience !== undefined &&
          employee.wissenExperience !== null &&
          employee.wissenExperience !== ""
            ? ` (${employee.wissenExperience} here)`
            : ""
        }`
      : "",
  ].filter(Boolean);

  // ---------- INFO (same content as the Detail screen panel's Info tab) ----------
  const infoRules = useMemo(() => loadRules(), []);
  const info = useMemo(() => {
    const older = (history.rows || [])
      .slice(1)
      .filter((record) => !isExceptionRecord(record));
    const live = {
      pb:
        (Number(employee.allocatedPBAmount) || 0) +
        (Number(employee.newPBToBeOffered) || 0),
      rb: Number(employee.newRB) || 0,
    };

    return buildInfo(employee, older, live, infoRules);
  }, [employee, history.rows, infoRules]);

  const infoAlerts = info.flags.filter((f) => f.level !== "green").length;
  const infoBadgeTone = info.flags.some((f) => f.level === "red")
    ? "bg-[#d64545]"
    : "bg-[#e8a317]";

  const INFO_TILE = {
    red: "border-[#d64545] bg-[#fdecec] border-l-4",
    amber: "border-[#e8a317] bg-[#fff1d6] border-l-4",
    green: "border-[#2e9b6a] bg-[#e8f6ee] border-l-4",
  };
  const INFO_TILE_VALUE = {
    red: "text-[#9b1c1c]",
    amber: "text-[#7a4a00]",
    green: "text-[#14663f]",
  };
  const INFO_FLAG = {
    red: "border-[#d64545] bg-[#fdecec]",
    amber: "border-[#e8a317] bg-[#fff6e0]",
    green: "border-[#2e9b6a] bg-[#e8f6ee]",
  };

  const renderInfo = () => {
    const order = { red: 0, amber: 1, green: 2 };
    const flags = [...info.flags].sort(
      (a, b) => order[a.level] - order[b.level],
    );

    return (
      <div className="pt-1">
        <div className="grid grid-cols-2 gap-1.5">
          {info.items.map((item) => (
            <div
              key={item.label}
              className={cn(
                "flex min-w-0 flex-col gap-px rounded-lg border px-2.5 py-1.5",
                item.lv ? INFO_TILE[item.lv] : "border-[#e5e7eb] bg-white",
              )}
            >
              <span className="text-[10px] font-bold capitalize leading-tight tracking-[.03em] text-[#6b7280]">
                {item.label}
              </span>
              <b
                className={cn(
                  "break-words text-[13px]",
                  item.lv ? INFO_TILE_VALUE[item.lv] : "text-[#102a43]",
                )}
              >
                {item.value === undefined ||
                item.value === null ||
                item.value === ""
                  ? "—"
                  : String(item.value)}
              </b>
            </div>
          ))}
        </div>

        <h5 className="mb-1.5 mt-3.5 text-[10.5px] font-extrabold capitalize tracking-[.06em] text-[#6b7280]">
          Flags · {infoAlerts} to check
        </h5>

        {flags.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {flags.map((flag, index) => (
              <li
                key={`${flag.title}-${index}`}
                className={cn(
                  "rounded-[7px] border-l-4 px-2.5 py-[5px] text-[11.5px]",
                  INFO_FLAG[flag.level],
                  flag.level === "green" && "opacity-90",
                )}
              >
                <b className="text-[#111827]">{flag.title}</b>
                {flag.text && (
                  <span className="ml-1.5 text-[#4a5868]">{flag.text}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-[11.5px] text-[#6b7280]">Nothing to flag.</div>
        )}
      </div>
    );
  };

  // ---------- FEEDBACK ----------
  const renderHistoryState = () => {
    if (history.loading) {
      return <PanelInfo>Loading appraisal history...</PanelInfo>;
    }

    if (history.error) {
      return (
        <div className="mt-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-2.5 py-2 text-[12px] text-[#b91c1c]">
          {history.error}
          <button
            type="button"
            onClick={history.onRetry}
            className="ml-2 font-bold underline"
          >
            Retry
          </button>
        </div>
      );
    }

    return null;
  };

  const renderTimelineDot = (index) => (
    <span
      className={cn(
        "absolute -left-[17px] top-[11px] size-[9px] rounded-full border-2",
        index === 0
          ? "border-[#102a43] bg-[#102a43]"
          : "border-[#c7cdd6] bg-white",
      )}
    />
  );

  // Timeline built from the Feedback & Rating table (one entry per cycle).
  const renderFeedbackEntries = (entries, promoOf) => (
    <ul className="relative m-0 mt-1 list-none p-0 pl-[18px]">
      <span className="absolute bottom-2 left-[5px] top-2 w-px bg-[#e0e4ea]" />

      {entries.map((entry, index) => {
        const promotion = promoOf ? promoOf(entry) : "";

        return (
          <li key={entry.key} className="relative pb-2.5 pt-1.5">
            {renderTimelineDot(index)}

            <span className="font-extrabold text-[#102a43]">{entry.cycle}</span>

            {entry.current && <PanelChip tone="now">This cycle</PanelChip>}

            {entry.title ? (
              <div className="text-[#6b7280]">{entry.title}</div>
            ) : null}

            {entry.sub ? (
              <div className="text-[11.5px] text-[#6b7280]">{entry.sub}</div>
            ) : null}

            {entry.chips.map((chip) => (
              <PanelChip key={chip.label}>
                {chip.label} <b>{chip.value}</b>
              </PanelChip>
            ))}

            {promotion ? (
              <PanelChip tone={/^y/i.test(promotion) ? "good" : undefined}>
                {/^y/i.test(promotion) ? "Promoted" : `Promotion: ${promotion}`}
              </PanelChip>
            ) : null}

            {entry.text ? (
              <div className="mt-1 leading-[1.45] text-[#1f2937]">
                {entry.text}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );

  const renderFeedback = () => {
    const stateNode = renderHistoryState();

    // Feedback & Rating table data (when this login may read it).
    if (feedbackData.items.length) {
      const historyEntries = history.rows.map((item, index) => ({
        key: `history-${index}`,
        cycleKey: cycleKey(item.cycleName || item.year),
        cycle: item.cycleName || item.year,
        current: index === 0,
        title: item.designation !== "—" ? item.designation : "",
        sub: "",
        chips:
          item.rating &&
          String(item.rating).trim() !== "" &&
          item.rating !== "—"
            ? [{ label: "Manager rating", value: `${item.rating} / 5` }]
            : [],
        text: item.feedback && item.feedback !== "—" ? item.feedback : "",
      }));
      const promotionByCycle = new Map(
        history.rows.map((item) => [
          cycleKey(item.cycleName || item.year),
          item.promotion && item.promotion !== "—" ? item.promotion : "",
        ]),
      );

      const entries = buildFeedbackEntries(sub, feedbackData.items, {
        currentCycleName,
        fallback: sub === "manager" ? historyEntries : [],
      });

      if (entries.length) {
        return renderFeedbackEntries(
          entries,
          sub === "manager"
            ? (entry) => promotionByCycle.get(entry.cycleKey) || ""
            : undefined,
        );
      }
    }

    if (sub === "manager") {
      if (stateNode) {
        return stateNode;
      }

      if (!history.rows.length) {
        return <PanelInfo>No manager feedback recorded.</PanelInfo>;
      }

      return (
        <ul className="relative m-0 mt-1 list-none p-0 pl-[18px]">
          <span className="absolute bottom-2 left-[5px] top-2 w-px bg-[#e0e4ea]" />

          {history.rows.map((item, index) => {
            const hasRating =
              item.rating &&
              String(item.rating).trim() !== "" &&
              item.rating !== "—";
            const hasPromotion = item.promotion && item.promotion !== "—";
            const hasText = item.feedback && item.feedback !== "—";

            return (
              <li
                key={`${normalizeCycleKey(item.cycleName || item.year)}-${index}`}
                className="relative pb-2.5 pt-1.5"
              >
                {renderTimelineDot(index)}

                <span className="font-extrabold text-[#102a43]">
                  {item.cycleName || item.year}
                </span>

                {index === 0 && <PanelChip tone="now">This cycle</PanelChip>}

                <div className="text-[#6b7280]">
                  {item.designation !== "—" ? item.designation : ""}
                </div>

                {hasRating && (
                  <PanelChip>
                    Manager rating <b>{item.rating} / 5</b>
                  </PanelChip>
                )}

                {hasPromotion && (
                  <PanelChip
                    tone={/^y/i.test(item.promotion) ? "good" : undefined}
                  >
                    {/^y/i.test(item.promotion)
                      ? "Promoted"
                      : `Promotion: ${item.promotion}`}
                  </PanelChip>
                )}

                {hasText && (
                  <div className="mt-1 leading-[1.45] text-[#1f2937]">
                    {item.feedback}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      );
    }

    if (sub === "client") {
      // Expects row.clientFeedback = [{ year, client, rating, text }] if you add it later.
      const clientFeedback = Array.isArray(employee.clientFeedback)
        ? employee.clientFeedback
        : [];

      if (!clientFeedback.length) {
        return <PanelInfo>No client feedback recorded.</PanelInfo>;
      }

      return (
        <ul className="relative m-0 mt-1 list-none p-0 pl-[18px]">
          <span className="absolute bottom-2 left-[5px] top-2 w-px bg-[#e0e4ea]" />

          {clientFeedback.map((item, index) => (
            <li
              key={`${item.year}-${index}`}
              className="relative pb-2.5 pt-1.5"
            >
              {renderTimelineDot(index)}

              <span className="font-extrabold text-[#102a43]">{item.year}</span>

              {item.client && (
                <span className="text-[#6b7280]"> · {item.client}</span>
              )}

              {item.rating !== undefined && item.rating !== null && (
                <div>
                  <PanelChip>
                    Client rating <b>{item.rating}</b>
                  </PanelChip>
                </div>
              )}

              {item.text && (
                <div className="mt-1 leading-[1.45] text-[#1f2937]">
                  {item.text}
                </div>
              )}
            </li>
          ))}
        </ul>
      );
    }

    // other
    return <PanelInfo>No Other Feedback Available</PanelInfo>;
  };

  // ---------- REQUEST (Tech Ed login only) ----------
  const renderRequest = () => (
    <div>
      {reqSent && <PanelInfo tone="good">✓ {reqSent}</PanelInfo>}

      {canDelegate && (
        <PanelCard title="Delegation request">
          <div className="space-y-2">
            <div className="text-[11.5px] text-[#6b7280]">
              HR approves or rejects it from the Delegation screen. The current
              value stays until HR approves.
            </div>

            <div className="text-[12px] text-[#374151]">
              <b>{employee.name}</b> · {employee.empId}
            </div>

            <select
              value={reqField}
              onChange={(event) => {
                setReqField(event.target.value);
                setReqPerson("");
              }}
              className={FIELD_CLASS}
            >
              {REQUEST_FIELDS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <div className="text-[11.5px] text-[#6b7280]">
              Current:{" "}
              <b className="text-[#111827]">
                {currentAssignee || "— not set —"}
              </b>
            </div>

            <select
              value={reqPerson}
              onChange={(event) => setReqPerson(event.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">Select new assignee...</option>
              {requestPeople.map((person) => (
                <option key={person.empId} value={person.empId}>
                  {person.label}
                </option>
              ))}
            </select>

            <textarea
              value={reqReason}
              onChange={(event) => setReqReason(event.target.value)}
              placeholder="Reason (mandatory)"
              maxLength={2000}
              rows={2}
              className="w-full resize-y rounded-md border border-[#cbd5e1] bg-white px-2 py-1.5 text-[11.5px] outline-none focus:border-[#102a43]"
            />

            <button
              type="button"
              disabled={!reqPerson || !reqReason.trim()}
              onClick={sendDelegation}
              className="rounded-md bg-[#173b63] px-3 py-1.5 text-[11.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send delegation request
            </button>
          </div>
        </PanelCard>
      )}

      <PanelCard title="Screen request">
        <div className="space-y-2">
          <div className="text-[11.5px] text-[#6b7280]">
            Ask HR for a change to this employee's screen.
          </div>

          <textarea
            value={screenNote}
            onChange={(event) => setScreenNote(event.target.value)}
            placeholder="Note (optional)"
            maxLength={2000}
            rows={2}
            className="w-full resize-y rounded-md border border-[#cbd5e1] bg-white px-2 py-1.5 text-[11.5px] outline-none focus:border-[#102a43]"
          />

          <button
            type="button"
            onClick={sendScreen}
            className="rounded-md border border-[#173b63] px-3 py-1.5 text-[11.5px] font-semibold text-[#173b63] hover:bg-slate-50"
          >
            Send screen request
          </button>
        </div>
      </PanelCard>
    </div>
  );

  // ---------- MORE (My view: density, columns show / wrap) ----------
  const renderMore = () => (
    <div className="pt-1">
      <h5 className="mb-1.5 text-[10.5px] font-extrabold capitalize tracking-[.06em] text-[#6b7280]">
        Row density
      </h5>

      <div className="inline-flex gap-1.5">
        {[
          ["compact", "Compact"],
          ["comfortable", "Comfortable"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view.density === key}
            onClick={() => view.onDensity(key)}
            className={cn(
              "rounded-[14px] border px-3 py-[3px] text-[11.5px]",
              view.density === key
                ? "border-[#27548a] bg-[#27548a] font-bold text-white"
                : "border-[#d1d5db] bg-white text-[#111827]",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <hr className="my-3 border-[#e5e7eb]" />

      <h5 className="mb-1.5 text-[10.5px] font-extrabold capitalize tracking-[.06em] text-[#6b7280]">
        Saved with your view
      </h5>

      <div className="text-[11.5px] leading-[1.45] text-[#6b7280]">
        Column widths: {view.widthsSet} set (drag a column edge — kept
        automatically)
        <br />
        Filters: {view.filterCount} column{view.filterCount === 1 ? "" : "s"} ·
        Sort: {view.sortLabel || "none"}
      </div>

      <hr className="my-3 border-[#e5e7eb]" />

      <h5 className="mb-1.5 text-[10.5px] font-extrabold capitalize tracking-[.06em] text-[#6b7280]">
        Columns
      </h5>

      <table className="w-full border-collapse text-[12px]">
        <thead>
          <tr>
            <th className="border-b border-[#e5e7eb] px-1 py-1 text-left text-[10.5px] font-bold text-[#6b7280]">
              Column
            </th>
            <th className="w-12 border-b border-[#e5e7eb] px-1 py-1 text-center text-[10.5px] font-bold text-[#6b7280]">
              Show
            </th>
            <th className="w-12 border-b border-[#e5e7eb] px-1 py-1 text-center text-[10.5px] font-bold text-[#6b7280]">
              Wrap
            </th>
            <th className="w-16 border-b border-[#e5e7eb] px-1 py-1 text-center text-[10.5px] font-bold text-[#6b7280]">
              <span className="inline-flex items-center gap-1">
                Tag
                <span className="group relative inline-flex">
                  <span
                    tabIndex={0}
                    role="img"
                    aria-label="What is a tag?"
                    title="Tag: shows this column's value as a small tag under the Employee name."
                    className="inline-flex h-[14px] w-[14px] cursor-help items-center justify-center rounded-full border border-[#9aa5b1] text-[9px] font-bold italic leading-none text-[#6b7280]"
                  >
                    i
                  </span>
                  <span className="pointer-events-none absolute right-0 top-full z-20 mt-1 hidden w-[210px] rounded-md border border-[#d1d5db] bg-white p-2 text-left text-[11px] font-normal normal-case leading-snug text-[#374151] shadow-lg group-hover:block group-focus-within:block">
                    <b className="block text-[#102a43]">Tag</b>
                    Tick Tag for a column and its value is shown as a small tag
                    under that employee's name in the Employee column. Empty
                    values are not tagged. Untick to remove it.
                  </span>
                </span>
              </span>
            </th>
          </tr>
        </thead>

        <tbody>
          {view.columns.map((col) => {
            const fixed = FROZEN_KEYS.has(col.key);
            const label = fixed ? "Employee" : col.label;

            return (
              <tr key={col.key}>
                <td className="border-b border-[#f0f1f3] px-1 py-[5px]">
                  {label}
                  {fixed && (
                    <span className="ml-1 text-[11px] text-[#6b7280]">
                      (fixed)
                    </span>
                  )}
                </td>

                <td className="border-b border-[#f0f1f3] px-1 py-[5px] text-center">
                  <input
                    type="checkbox"
                    checked={fixed ? true : !view.hidden[col.key]}
                    disabled={fixed}
                    onChange={() => view.onToggleShow(col.key)}
                    aria-label={`Show ${label}`}
                    className="accent-[#102a43]"
                  />
                </td>

                <td className="border-b border-[#f0f1f3] px-1 py-[5px] text-center">
                  <input
                    type="checkbox"
                    checked={view.wrapOf(col.key)}
                    onChange={() => view.onToggleWrap(col.key)}
                    aria-label={`Wrap ${label}`}
                    className="accent-[#102a43]"
                  />
                </td>

                <td className="border-b border-[#f0f1f3] px-1 py-[5px] text-center">
                  <input
                    type="checkbox"
                    checked={!fixed && !!view.tag[col.key]}
                    disabled={fixed}
                    onChange={() => view.onToggleTag(col.key)}
                    aria-label={`Tag ${label}`}
                    className="accent-[#102a43]"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <aside
      className="appraisal-side relative flex shrink-0 flex-col border-l border-[#d5dce5] bg-white text-[12.5px] text-[#111827]"
      style={{ width: panelWidth, fontFamily: PANEL_FONT }}
    >
      {/* drag grip (left edge) */}
      <div
        onPointerDown={startResize}
        title="Drag to resize"
        className="group absolute bottom-0 left-0 top-0 z-[2] w-2 cursor-ew-resize"
      >
        <span
          className={cn(
            "absolute left-[2px] top-1/2 -mt-[18px] h-9 w-1 rounded",
            dragging ? "bg-[#102a43]" : "bg-[#d1d5db] group-hover:bg-[#102a43]",
          )}
        />
      </div>

      {/* header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-[#e5e7eb] py-2 pl-4 pr-2.5">
        <div
          className="min-w-0 flex-1 text-[12px] leading-[1.35] text-[#374151]"
          title={`${employee.name} · ${headerParts.join(" · ")}`}
        >
          <b className="text-[13px] text-[#102a43]">{employee.name}</b>
          {headerParts.length > 0 && <> · {headerParts.join(" · ")}</>}
        </div>

        <button
          type="button"
          onClick={() =>
            setWidth((w) => Math.max(PANEL_MIN_WIDTH, w - PANEL_STEP))
          }
          disabled={width <= PANEL_MIN_WIDTH}
          title="Decrease panel width"
          aria-label="Decrease panel width"
          className="h-[26px] min-w-[26px] shrink-0 rounded-md border border-[#d1d5db] bg-white px-1.5 text-[14px] font-bold leading-none text-[#374151] hover:border-[#102a43] hover:text-[#102a43] disabled:cursor-not-allowed disabled:opacity-40"
        >
          −
        </button>

        <button
          type="button"
          onClick={() =>
            setWidth((w) => Math.min(PANEL_MAX_WIDTH, w + PANEL_STEP))
          }
          disabled={width >= PANEL_MAX_WIDTH}
          title="Increase panel width"
          aria-label="Increase panel width"
          className="h-[26px] min-w-[26px] shrink-0 rounded-md border border-[#d1d5db] bg-white px-1.5 text-[14px] font-bold leading-none text-[#374151] hover:border-[#102a43] hover:text-[#102a43] disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>

        <button
          type="button"
          onClick={onClose}
          title="Close"
          aria-label="Close panel"
          className="flex h-[26px] min-w-[26px] shrink-0 items-center justify-center rounded-md border border-[#d1d5db] bg-white px-1.5 text-[#374151] hover:border-[#102a43] hover:text-[#102a43]"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* tabs */}
      <div
        className="flex shrink-0 border-b border-[#e5e7eb] bg-[#fafafb]"
        role="tablist"
      >
        {panelTabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            onClick={() => setTab(key)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 border-b-2 py-[10px] text-[13px]",
              activeTab === key
                ? "border-[#2f6fed] bg-[#e8f0fe] font-extrabold text-[#1d4fa8]"
                : "border-transparent font-semibold text-[#6b7280]",
            )}
          >
            <span className="size-2 shrink-0 rounded-full bg-[#2f6fed]" />
            {label}
            {key === "info" && infoAlerts > 0 && (
              <span
                className={cn(
                  "inline-block min-w-4 rounded-full px-[5px] text-center text-[10.5px] font-bold leading-4 text-white",
                  infoBadgeTone,
                )}
              >
                {infoAlerts}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* sub buttons (Feedback only) */}
      {subList.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5 pb-1 pl-4 pr-3.5 pt-2.5">
          {subList.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sub === key}
              onClick={() =>
                setSubs((previous) => ({ ...previous, [activeTab]: key }))
              }
              className={cn(
                "rounded-[14px] border px-2.5 py-[3px] text-[11.5px]",
                sub === key
                  ? "border-[#2f6fed] bg-[#e8f0fe] font-bold text-[#1d4fa8]"
                  : "border-[#d1d5db] bg-white text-[#4b5563] hover:border-[#9ca3af]",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* body */}
      <div className="min-h-0 flex-1 overflow-auto pb-3.5 pl-4 pr-3.5 pt-1.5">
        {activeTab === "info" ? (
          renderInfo()
        ) : activeTab === "feedback" ? (
          <div
            className="rp"
            style={{
              width: "100%",
              minWidth: 0,
              maxWidth: "none",
              border: 0,
              boxShadow: "none",
              background: "transparent",
              height: "auto",
            }}
          >
            <style>{PANEL_CSS}</style>
            <div style={{ overflowX: "auto", maxWidth: "100%" }}>
              <FeedbackTab
                employee={employee}
                history={(history.rows || [])
                  .slice(1)
                  .filter((record) => !isExceptionRecord(record))}
                items={feedbackData.items}
                currentCycleName={currentCycleName}
              />
            </div>
          </div>
        ) : activeTab === "request" ? (
          renderRequest()
        ) : (
          renderMore()
        )}
      </div>
    </aside>
  );
}

// ============================================================
// COMPONENT
// ============================================================

/* ============================================================
   DRAFT CELLS
   What the user is typing lives INSIDE these small components, so a keystroke
   re-renders only the cell being typed in - not the whole grid. Nothing is
   saved or recalculated until the cell is left (Enter / Tab / click away),
   when `onCommit` runs the normal commit for that one row.
   ============================================================ */

function DraftInputCell({
  inputRef,
  inputType,
  numeric,
  idleValue, // shown while the cell is not being edited (formatted)
  storedValue, // raw value the draft starts from
  baseClass,
  getPayError, // (raw) => message | ""
  saving,
  selectOnFocus,
  rejectChange, // (value) => true to ignore this keystroke
  onFocusCell, // return true to cancel editing (blocked cell)
  onDraft, // (value, element) - side effects only, no state
  onCommit, // (raw, element)
  onKeyDown,
  onDoubleClick,
  onMouseDown,
}) {
  const [draft, setDraft] = useState(null);
  const focused = draft !== null;
  const rawNow = focused ? draft : storedValue;
  const payError = getPayError ? getPayError(rawNow) : "";
  const payNote = payError && focused ? payError : "";

  return (
    <div
      className={cn(
        "relative flex min-h-[30px] w-full px-1.5",
        // With a note: 11px above the field and 11px for the note below it,
        // so the row grows evenly and the other cells line up with the field.
        payNote ? "flex-col justify-start pb-0 pt-[11px]" : "items-center py-1",
      )}
    >
      <input
        ref={inputRef}
        type={inputType}
        inputMode={numeric ? "decimal" : undefined}
        value={focused ? draft : idleValue}
        onMouseDown={onMouseDown}
        onFocus={(event) => {
          const input = event.currentTarget;

          if (onFocusCell && onFocusCell(event) === true) return;

          setDraft(storedValue);

          if (selectOnFocus) {
            requestAnimationFrame(() => {
              if (document.activeElement === input) input.select();
            });
          }
        }}
        onChange={(event) => {
          const value = event.target.value;

          if (rejectChange && rejectChange(value)) return;

          setDraft(value);
          onDraft(value, event.currentTarget);
        }}
        onBlur={(event) => {
          const raw = draft !== null ? draft : event.target.value;

          setDraft(null);
          onCommit(raw, event.currentTarget);
        }}
        onKeyDown={onKeyDown}
        onDoubleClick={onDoubleClick}
        className={cn(baseClass, payError && PAY_ERROR_CLASS)}
        aria-invalid={payError ? true : undefined}
      />

      {payNote && (
        <span
          role="alert"
          className="block h-[11px] whitespace-nowrap text-[10.5px] font-semibold leading-[11px] text-[#b42318]"
        >
          {payNote}
        </span>
      )}

      {saving && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#16803c]">
          <Check className="size-3" />
        </span>
      )}
    </div>
  );
}

function DraftTextareaCell({
  inputRef,
  storedValue,
  wraps,
  className,
  onFocusCell,
  onDraft,
  onCommit,
  onKeyDown,
  onDoubleClick,
}) {
  const [draft, setDraft] = useState(null);
  const focused = draft !== null;

  return (
    <div className="flex min-h-[30px] w-full items-center px-1.5 py-[2px]">
      <textarea
        ref={inputRef}
        rows={1}
        wrap={wraps ? "soft" : "off"}
        value={focused ? draft : storedValue}
        onFocus={(event) => {
          onFocusCell?.(event);
          setDraft(storedValue);

          if (wraps) {
            event.currentTarget.style.height = "auto";
            event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
          }
        }}
        onChange={(event) => {
          const value = event.target.value;

          setDraft(value);
          onDraft(value, event.currentTarget);

          if (wraps) {
            event.target.style.height = "auto";
            event.target.style.height = `${event.target.scrollHeight}px`;
          }
        }}
        onBlur={(event) => {
          const raw = draft !== null ? draft : event.target.value;

          setDraft(null);
          event.target.style.height = "";
          onCommit(raw, event.currentTarget);
        }}
        onKeyDown={onKeyDown}
        onDoubleClick={onDoubleClick}
        className={className}
      />
    </div>
  );
}

const PAY_ERROR_CLASS =
  "border-[#f1a9a0] bg-[#ffe9e7] text-[#b42318] focus:border-[#d92d20] focus:bg-[#ffe9e7] focus:ring-[#d92d20]/30";

export function AppraisalGrid({
  rows,
  verticalLayout = false,
  filters,
  setFilter,
  optionsFor,
  valuesFor,
  onClearAll,
  selected,
  toggleSelected,
  toggleAll,

  showHistory,
  setShowHistory,
  focusEmployeeId,
  // Several employees to highlight at once (the last Bulk Edit). When given,
  // it is used instead of focusEmployeeId.
  focusEmployeeIds,
  onFocusEmployeeHandled,

  isTechEd = false,
  isHR = false,
  onRequest,
  exceptionalMode = false,
  onEmployeeOpen,
  historyOnly = false,
  historyEmployee = null,
}) {
  const { updateCell, updateLinkedCells, bulkUpdate, modified, readOnlyCycle } =
    useAppraisal();
  const currentCycleName = useCurrentCycleName() || CURRENT_APPRAISAL_YEAR;
  const [selectedLocation] = useSelectedLocation();
  const cycleDisplayNameForEmployee = (employee) => {
    const employeeLocation =
      locationOfRow(employee) ||
      (!isAllLocations(selectedLocation) ? selectedLocation : "");
    const baseCycleName = cycleNameWithoutLocation(currentCycleName);
    return employeeLocation && baseCycleName
      ? `${employeeLocation} - ${baseCycleName}`
      : currentCycleName;
  };

  //  This loads the rules from the existing designationmasterapi endpoint in read-only appraisal mode.
  const [designationRules, setDesignationRules] = useState(null);
  const [designationRulesLoading, setDesignationRulesLoading] = useState(true);
  const [designationRulesError, setDesignationRulesError] = useState("");
  const [designationPopupMessage, setDesignationPopupMessage] = useState("");

  useEffect(() => {
    if (!designationPopupMessage) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setDesignationPopupMessage("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [designationPopupMessage]);

  useEffect(() => {
    let cancelled = false;

    async function fetchDesignationRules() {
      setDesignationRulesLoading(true);
      setDesignationRulesError("");

      try {
        const rules = await loadDesignationRules(selectedLocation);

        if (!cancelled) {
          setDesignationRules(rules);
        }
      } catch (error) {
        if (!cancelled) {
          setDesignationRulesError(
            error?.message || "Unable to load Designation Master rules.",
          );
        }
      } finally {
        if (!cancelled) {
          setDesignationRulesLoading(false);
        }
      }
    }

    fetchDesignationRules();

    return () => {
      cancelled = true;
    };
    // The rules are per location, so they are read again when the location changes.
  }, [selectedLocation]);
  // This uses the employee's existing row.designation as the current designation. The API then determines whether Single, Multiple, Group, or Free Select applies.

  const getNewTitleRule = (row) => {
    if (designationRulesLoading) {
      return {
        ok: false,
        options: [],
        prefill: "",
        message:
          "Designation Master rules are still loading. Please try again.",
      };
    }

    if (designationRulesError) {
      return {
        ok: false,
        options: [],
        prefill: "",
        message: `Unable to load Designation Master rules: ${designationRulesError}`,
      };
    }

    return newTitleChoices(designationRules, row.designation);
  };

  // Access rules (permissive when accessapi is unavailable).
  const access = useAccess();
  const sheetEditable =
    access.canScreen("appraisalSheet", "edit") && !readOnlyCycle;
  const canDelegate = access.canAction("delegateRequest") && !readOnlyCycle;
  const historyMetricColumns = HISTORY_METRIC_COLUMNS.filter(
    (col) => !access.isHidden(HISTORY_METRIC_FIELD[col.key]),
  );

  // Request tab: Tech Ed login only. HR sees Feedback + More.
  const showRequestTab = !exceptionalMode && (access.ok ? canDelegate : isTechEd && !isHR);

  const cellRefs = useRef({});
  const clickTimerRef = useRef(null);

  // ============================================================
  // MY VIEW (More tab): hidden columns, wrap, density
  // ============================================================

  const [viewPrefs, setViewPrefs] = useState(() => {
    const saved = readStore(VIEW_KEY, {});

    return {
      // Location and Source of Hire start unticked in Config > Show; an
      // explicit choice the user saved (true/false) wins over this default.
      hidden: { location: true, sourceOfHire: true, ...(saved.hidden || {}) },
      wrap: saved.wrap || {},
      tag: saved.tag || {},
      density: saved.density === "compact" ? "compact" : "comfortable",
    };
  });

  useEffect(() => {
    writeStore(VIEW_KEY, viewPrefs);
  }, [viewPrefs]);

  const wrapOf = useCallback(
    (key) => (key in viewPrefs.wrap ? !!viewPrefs.wrap[key] : true),
    [viewPrefs.wrap],
  );

  const toggleShow = useCallback((key) => {
    if (FROZEN_KEYS.has(key)) {
      return;
    }

    setViewPrefs((previous) => {
      const hidden = { ...previous.hidden };

      // Store an explicit true/false so the default-hidden columns can be re-shown.
      hidden[key] = !hidden[key];

      return { ...previous, hidden };
    });
  }, []);

  const toggleWrap = useCallback((key) => {
    setViewPrefs((previous) => {
      const current = key in previous.wrap ? !!previous.wrap[key] : true;

      return { ...previous, wrap: { ...previous.wrap, [key]: !current } };
    });
  }, []);

  const toggleTag = useCallback((key) => {
    if (FROZEN_KEYS.has(key)) {
      return;
    }

    setViewPrefs((previous) => {
      const tag = { ...(previous.tag || {}) };

      if (tag[key]) {
        delete tag[key];
      } else {
        tag[key] = true;
      }

      return { ...previous, tag };
    });
  }, []);

  const setDensity = useCallback((density) => {
    setViewPrefs((previous) => ({ ...previous, density }));
  }, []);

  // ============================================================
  // MY NOTES
  // ============================================================

  const [notesOpen, setNotesOpen] = useState(false);
  const [notesSlot, setNotesSlot] = useState(null);
  const [groupSlot, setGroupSlot] = useState(null);
  const notesWrapRef = useRef(null);

  useEffect(() => {
    setNotesSlot(document.getElementById("appraisal-my-notes-slot"));
    setGroupSlot(document.getElementById("appraisal-group-slot"));
  }, []);

  useEffect(() => {
    if (!notesOpen) {
      return undefined;
    }

    const handleOutside = (event) => {
      if (
        notesWrapRef.current &&
        !notesWrapRef.current.contains(event.target)
      ) {
        setNotesOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setNotesOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [notesOpen]);

  const [notesCount, setNotesCount] = useState(
    () => readStore(NOTES_KEY, []).length,
  );

  // refresh the little counter whenever the popover is closed
  useEffect(() => {
    if (!notesOpen) {
      setNotesCount(readStore(NOTES_KEY, []).length);
    }
  }, [notesOpen]);

  // ============================================================
  // LOCAL EDIT DRAFTS
  // ============================================================

  // (What the user is typing is kept inside each cell - see DraftInputCell -
  // so typing never re-renders the whole grid.)

  // Small history pop-up while typing: { rowId, colKey, raw }.
  const [typing, setTyping] = useState(null);
  const [typingClosed, setTypingClosed] = useState(false);
  const typingAnchorRef = useRef(null);

  const gridViewportRef = useRef(null);

  // ============================================================
  // COLUMN RESIZE / ORDER
  // ============================================================

  // Column widths are remembered per login (browser storage), so a refresh or
  // a fresh login keeps the widths the person dragged.
  const widthUser = useCatalystUser();
  const widthStoreKey = `${WIDTH_KEY}:${String(
    widthUser?.email ||
      widthUser?.email_id ||
      widthUser?.user_id ||
      widthUser?.name ||
      "me",
  ).toLowerCase()}`;

  const [columnWidths, setColumnWidths] = useState(() => {
    const saved = readStore(widthStoreKey, {});

    return Object.fromEntries(
      GRID_COLUMNS.map((column) => {
        const stored = Number(saved?.[column.key]);

        return [
          column.key,
          Number.isFinite(stored) && stored >= MIN_WIDTH && stored <= MAX_WIDTH
            ? stored
            : getWidth(column),
        ];
      }),
    );
  });

  // Save only the columns whose width differs from the default.
  useEffect(() => {
    const changed = {};

    GRID_COLUMNS.forEach((column) => {
      const width = columnWidths[column.key];

      if (width !== undefined && width !== getWidth(column)) {
        changed[column.key] = width;
      }
    });

    writeStore(widthStoreKey, changed);
  }, [columnWidths, widthStoreKey]);

  const resizeRef = useRef(null);

  // Column order is set by HR per location (saved by accessapi); until it loads,
  // or when HR never changed it, the default order is used.
  const { order: sharedColumnOrder, save: saveSharedColumnOrder } =
    useSharedColumnOrder(
      isAllLocations(selectedLocation) ? "All" : selectedLocation,
    );
  const columnOrder = useMemo(
    () => mergeColumnOrder(sharedColumnOrder, DEFAULT_COLUMN_ORDER),
    [sharedColumnOrder],
  );
  const { effectiveId: viewAsId } = useViewAs();
  // Only an HR login that is also looking at the HR view can move columns.
  const canReorderColumns = isHR && viewAsId === "hr";
  const [orderMenu, setOrderMenu] = useState(null);

  // every column this login may see (before the user's own Show / hide)
  const allColumns = useMemo(
    () =>
      columnOrder
        .map((key) => GRID_COLUMNS.find((column) => column.key === key))
        .filter(
          (column) =>
            column &&
            !UI_HIDDEN_KEYS.has(column.key) &&
            !access.isHidden(column.key),
        ),
    [columnOrder, access],
  );

  // columns actually drawn
  const orderedColumns = useMemo(
    () =>
      allColumns.filter(
        (column) =>
          !MERGED_PCT_KEYS.has(column.key) &&
          (FROZEN_KEYS.has(column.key) || !viewPrefs.hidden[column.key]),
      ),
    [allColumns, viewPrefs.hidden],
  );

  // Columns ticked "Tag" in Config: their value is shown as a tag under the
  // employee's name (works even when the column itself is hidden).
  const taggedColumns = useMemo(
    () =>
      allColumns.filter(
        (column) => !FROZEN_KEYS.has(column.key) && viewPrefs.tag?.[column.key],
      ),
    [allColumns, viewPrefs.tag],
  );
  const tagValueOf = (row, column) => {
    const raw = row[column.key];
    if (raw === null || raw === undefined || String(raw).trim() === "")
      return "";
    const text = String(formatValue(row, column) ?? "")
      .replace(/^₹\s?/, "")
      .trim();
    return text === "—" || text === "-" ? "" : text;
  };

  const widthOf = useCallback(
    (column) =>
      columnWidths[column.key] !== undefined
        ? columnWidths[column.key]
        : getWidth(column),
    [columnWidths],
  );

  const startColumnResize = useCallback(
    (event, column) => {
      event.preventDefault();
      event.stopPropagation();

      resizeRef.current = {
        key: column.key,
        startX: event.clientX,
        startWidth: widthOf(column),
      };

      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    },
    [widthOf],
  );

  useEffect(() => {
    const handlePointerMove = (event) => {
      if (!resizeRef.current) {
        return;
      }

      const { key, startX, startWidth } = resizeRef.current;

      const nextWidth = Math.min(
        MAX_WIDTH,
        Math.max(MIN_WIDTH, startWidth + event.clientX - startX),
      );

      setColumnWidths((previous) => ({ ...previous, [key]: nextWidth }));
    };

    const handlePointerUp = () => {
      resizeRef.current = null;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, []);

  // ============================================================
  // STICKY COLUMN OFFSETS  [checkbox] [Employee]
  // ============================================================

  const frozenLeftOf = (key) => (key === "name" ? SELECT_WIDTH : undefined);

  // ============================================================
  // STATES
  // ============================================================

  const [active, setActive] = useState(null);
  const [saving, setSaving] = useState({});
  const [currentPage, setCurrentPage] = useState(1);

  // ============================================================
  // GROUP BY / SORT
  // ============================================================

  // groupBy: the column the rows are grouped by (one column, Excel-style).
  // sortList: up to 3 sort levels; the newest sort becomes level 1.
  const [groupBy, setGroupBy] = useState([]);
  const [sortList, setSortList] = useState([]);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const MAX_SORT_LEVELS = 3;

  const addSort = useCallback((key, dir, label) => {
    setSortList((previous) =>
      [
        { key, dir, label },
        ...previous.filter((item) => item.key !== key),
      ].slice(0, MAX_SORT_LEVELS),
    );
    setCurrentPage(1);
  }, []);

  const setGroupColumn = useCallback((key, label) => {
    setCollapsedGroups({});
    setGroupBy(key ? [{ key, dir: "asc", label }] : []);
    setCurrentPage(1);
  }, []);

  const toggleGroupColumn = useCallback(
    (key, label) => {
      setCollapsedGroups({});
      setCurrentPage(1);
      setGroupBy(
        groupBy.some((item) => item.key === key)
          ? []
          : [{ key, dir: "asc", label }],
      );
    },
    [groupBy],
  );

  const clearAllGroups = useCallback(() => {
    setGroupBy([]);
    setCollapsedGroups({});
  }, []);
  const clearAllSorts = useCallback(() => setSortList([]), []);

  const getGroupValue = useCallback((row, col) => {
    if (col.computed && typeof col.fn === "function") {
      return col.fn(row);
    }

    return row[col.key];
  }, []);

  const compareGroupValues = useCallback(
    (rowA, rowB, col) => {
      const a = getGroupValue(rowA, col);
      const b = getGroupValue(rowB, col);

      if (isNumericType(col.type)) {
        return (Number(a) || 0) - (Number(b) || 0);
      }

      return String(a !== null && a !== undefined ? a : "").localeCompare(
        String(b !== null && b !== undefined ? b : ""),
      );
    },
    [getGroupValue],
  );

  // Group columns sort first so sections stay contiguous, then the sort levels.
  const sortSpecs = useMemo(() => {
    const toSpec = (item) => {
      const column = GRID_COLUMNS.find((entry) => entry.key === item.key);

      return column ? { ...item, column } : null;
    };

    const groupColumns = groupBy.map(toSpec).filter(Boolean);
    const sortColumns = sortList
      .filter((item) => !groupBy.some((group) => group.key === item.key))
      .map(toSpec)
      .filter(Boolean);

    return { groupColumns, ordered: [...groupColumns, ...sortColumns] };
  }, [groupBy, sortList]);

  const sortedRows = useMemo(() => {
    const { ordered } = sortSpecs;

    if (!ordered.length) {
      return rows;
    }

    return [...rows].sort((rowA, rowB) => {
      for (const spec of ordered) {
        const result = compareGroupValues(rowA, rowB, spec.column);

        if (result !== 0) {
          return spec.dir === "desc" ? -result : result;
        }
      }

      return 0;
    });
  }, [rows, sortSpecs, compareGroupValues]);

  const groupedRows = useMemo(() => {
    const { groupColumns } = sortSpecs;

    if (!groupColumns.length) {
      return null;
    }

    const sortRows = (sourceRows) =>
      [...sourceRows].sort((rowA, rowB) => {
        for (const group of sortSpecs.ordered) {
          const result = compareGroupValues(rowA, rowB, group.column);

          if (result !== 0) {
            return group.dir === "desc" ? -result : result;
          }
        }

        return 0;
      });

    const buildLevel = (sourceRows, level) => {
      const group = groupColumns[level];
      const levelRows = sortRows(sourceRows);

      const sections = [];
      let currentKey;
      let currentRows = [];
      let hasCurrent = false;

      const pushSection = () => {
        if (!hasCurrent) {
          return;
        }

        const sampleRow = currentRows[0];
        const displayValue = sampleRow
          ? formatValue(sampleRow, group.column)
          : "";

        const label =
          displayValue === "" ||
          displayValue === null ||
          displayValue === undefined
            ? "(blank)"
            : displayValue;

        sections.push({
          key: `${group.key}:${String(currentKey)}:${level}:${sections.length}`,
          level,
          groupKey: group.key,
          label,
          rows: currentRows,
          children:
            level < groupColumns.length - 1
              ? buildLevel(currentRows, level + 1)
              : null,
        });
      };

      let previousRow = null;

      levelRows.forEach((row) => {
        const value = getGroupValue(row, group.column);

        if (
          !hasCurrent ||
          compareGroupValues(previousRow, row, group.column) !== 0
        ) {
          pushSection();

          currentKey = value;
          currentRows = [row];
          hasCurrent = true;
        } else {
          currentRows.push(row);
        }

        previousRow = row;
      });

      pushSection();

      return sections;
    };

    return buildLevel(rows, 0);
  }, [rows, sortSpecs, compareGroupValues, getGroupValue]);

  const flattenGroupedSections = useCallback((sections) => {
    const result = [];

    const walk = (items) => {
      items.forEach((section) => {
        if (section.children) {
          walk(section.children);
        } else {
          section.rows.forEach((row) => result.push(row));
        }
      });
    };

    walk(sections);

    return result;
  }, []);

  // ============================================================
  // TOTALS (sticky bottom row) — over every row the filters let through
  // ============================================================

  const totals = useMemo(() => {
    const sums = {};

    orderedColumns.forEach((col) => {
      if (SUM_COLUMN_KEYS.has(col.key)) {
        sums[col.key] = rows.reduce(
          (total, row) => total + (Number(getGroupValue(row, col)) || 0),
          0,
        );
      }
    });

    // Hike % total = simple average: sum of every employee's Hike % / number of employees.
    const hikeCol = orderedColumns.find((col) => col.key === "hikePct");
    const hikePctSum = rows.reduce(
      (total, row) =>
        total + (Number(hikeCol ? getGroupValue(row, hikeCol) : row.hikePct) || 0),
      0,
    );

    return { sums, hikePct: rows.length ? hikePctSum / rows.length : null };
  }, [rows, orderedColumns, getGroupValue]);

  // ============================================================
  // HISTORY FLASH (bottom panel cells affected by the last edit)
  // ============================================================

  const [historyFlashKeys, setHistoryFlashKeys] = useState(new Set());
  const historyFlashTimerRef = useRef(null);

  const flashHistoryFields = useCallback((field) => {
    const keys = HISTORY_FLASH_FIELDS[field];

    if (!keys || !keys.length) {
      return;
    }

    if (historyFlashTimerRef.current) {
      clearTimeout(historyFlashTimerRef.current);
    }

    setHistoryFlashKeys(new Set(keys));

    historyFlashTimerRef.current = setTimeout(() => {
      setHistoryFlashKeys(new Set());
    }, 1600);
  }, []);

  useEffect(
    () => () => {
      if (historyFlashTimerRef.current) {
        clearTimeout(historyFlashTimerRef.current);
      }
    },
    [],
  );

  // ============================================================
  // BLINK ON THE LAST EDITED CELL
  // ============================================================

  const [lastEditedKey, setLastEditedKey] = useState(null);
  const blinkTimerRef = useRef(null);

  const markEdited = useCallback((cellKey) => {
    if (blinkTimerRef.current) {
      clearTimeout(blinkTimerRef.current);
    }

    setLastEditedKey(cellKey);

    blinkTimerRef.current = setTimeout(() => setLastEditedKey(null), 1600);
  }, []);

  useEffect(
    () => () => {
      if (blinkTimerRef.current) {
        clearTimeout(blinkTimerRef.current);
      }
    },
    [],
  );

  // ============================================================
  // SAVE FLASH (must be declared before anything that reads it)
  // ============================================================

  const flashSaved = useCallback((key) => {
    setSaving((previous) => ({ ...previous, [key]: Date.now() }));

    setTimeout(() => {
      setSaving((previous) => {
        const next = { ...previous };

        delete next[key];

        return next;
      });
    }, 1200);
  }, []);

  // ============================================================
  // RIGHT PANEL OPEN STATE
  // ============================================================

  const [detailOpen, setDetailOpen] = useState(false);

  // ============================================================
  // SELECTED EMPLOYEE (drives the history panel + right panel)
  // ============================================================

  const [historyRow, setHistoryRow] = useState(null);
  // True when the selected person came from the Detailed Screen (shared selection), so the sheet
  // must open on the page that person is on (see "OPEN ON THE SELECTED EMPLOYEE'S PAGE" below).
  const selectedFromSharedRef = useRef(false);

  // Select the first employee by default so the panel is never empty.
  // If the person was already open in the Detailed Screen, start on them.
  useEffect(() => {
    if (historyEmployee?.empId) {
      setHistoryRow(historyEmployee);
    }
  }, [historyEmployee?.empId, historyEmployee?.id]);

  useEffect(() => {
    if (!historyRow && rows.length > 0) {
      const shared = getSelectedEmpId().toLowerCase();
      const match = shared
        ? rows.find(
            (row) =>
              String(row.empId || "")
                .trim()
                .toLowerCase() === shared,
          )
        : null;

      selectedFromSharedRef.current = Boolean(match);
      setHistoryRow(match || rows[0]);
    }
  }, [rows, historyRow]);

  // Remember the selected person for the Detailed Screen.
  useEffect(() => {
    if (historyRow?.empId) {
      setSelectedEmpId(historyRow.empId);
    }
  }, [historyRow?.empId]);

  // ============================================================
  // HISTORY LOADER (one request per employee, shared by the
  // bottom panel, the right panel and the YoY toast)
  // ============================================================

  const historyPromiseRef = useRef(new Map());

  const [historyByEmpId, setHistoryByEmpId] = useState({});

  const loadHistory = useCallback(
    (empId) => {
      const key = String(empId || "").trim();
      const requestKey = `${key}::${normalizeCycleKey(currentCycleName)}`;

      if (!key) {
        return Promise.resolve([]);
      }

      const existing = historyPromiseRef.current.get(requestKey);

      if (existing) {
        return existing;
      }

      setHistoryByEmpId((previous) => ({
        ...previous,
        [key]: { loading: true, data: [], error: "" },
      }));

      const promise = (async () => {
        const params = new URLSearchParams({ emp_id: key });
        if (currentCycleName) params.set("cycle_name", currentCycleName);
        const url = `${APPRAISAL_HISTORY_API_URL}?${params.toString()}`;

        const response = await catalystFetch(url);

        if (!response.ok) {
          throw new Error(
            `Failed to load appraisal history (${response.status}).`,
          );
        }

        const result = await response.json();

        if (!result?.success) {
          throw new Error(
            result?.message || "Failed to load appraisal history.",
          );
        }

        const records = Array.isArray(result?.data) ? result.data : [];

        return records.map(normalizeHistoryRecord).sort(sortHistoryDesc);
      })();

      historyPromiseRef.current.set(requestKey, promise);

      promise
        .then((data) => {
          // Do not remember an empty answer: the next time the panel opens for
          // this employee it asks the server again instead of showing "nothing"
          // for the rest of the session.
          if (!data.length) historyPromiseRef.current.delete(requestKey);

          setHistoryByEmpId((previous) => ({
            ...previous,
            [key]: { loading: false, data, error: "" },
          }));
        })
        .catch((error) => {
          console.error("Appraisal history fetch error:", error);

          historyPromiseRef.current.delete(requestKey);

          setHistoryByEmpId((previous) => ({
            ...previous,
            [key]: {
              loading: false,
              data: [],
              error: error?.message || "Unable to load appraisal history.",
            },
          }));
        });

      return promise;
    },
    [currentCycleName],
  );

  // Load history for the selected employee while a panel that needs it is open.
  useEffect(() => {
    if ((!showHistory && !detailOpen) || !historyRow?.empId) {
      return;
    }

    loadHistory(historyRow.empId).catch(() => {});
  }, [showHistory, detailOpen, historyRow?.empId, loadHistory]);

  // Live version of the selected row (the snapshot in state goes stale on edit).
  const liveHistoryRow = useMemo(() => {
    if (!historyRow) {
      return null;
    }

    return rows.find((row) => row.id === historyRow.id) || historyRow;
  }, [rows, historyRow]);

  const historyEmpKey = historyRow ? String(historyRow.empId || "").trim() : "";
  const historyState = historyByEmpId[historyEmpKey];
  const historyLoading = !historyState || historyState.loading;
  const historyError = historyState?.error || "";

  const historyData = useMemo(
    () =>
      buildHistoryView(
        historyState?.data || [],
        liveHistoryRow,
        cycleDisplayNameForEmployee(liveHistoryRow),
        exceptionalMode,
      ),
    [historyState, liveHistoryRow, currentCycleName, selectedLocation, exceptionalMode],
  );

  // History panel: Designation per cycle (Feedback & Rating), column order,
  // and drag-to-resize widths.
  const historyFeedback = useEmployeeFeedback(historyRow?.empId);
  const historyPanelColumns = HISTORY_PANEL_ORDER.map((key) =>
    historyMetricColumns.find((col) => col.key === key),
  ).filter(Boolean);
  const historyColKeys = historyPanelColumns.map((col) => col.key).join("|");
  const historyDefaultWidths = useMemo(() => {
    const metric = 81 / Math.max(historyPanelColumns.length, 1);
    return [9, 10, ...historyPanelColumns.map(() => metric)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyColKeys]);
  const {
    widths: historyWidths,
    startResize: startHistoryResize,
    reset: resetHistoryWidths,
  } = useColumnResize(historyDefaultWidths, historyColKeys);
  const historyTableRef = useRef(null);

  // ============================================================
  // CHANGE TOASTS
  // ============================================================

  const [cellToast, setCellToast] = useState(null);
  const cellToastTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (cellToastTimerRef.current) {
        clearTimeout(cellToastTimerRef.current);
      }
    },
    [],
  );

  const toastPosition = (anchor) => {
    const rect = anchor.getBoundingClientRect();
    const toastWidth = 280;

    const left = Math.max(
      8,
      Math.min(rect.left, window.innerWidth - toastWidth - 8),
    );

    let top = rect.bottom + 6;

    if (top + 70 > window.innerHeight) {
      top = Math.max(8, rect.top - 76);
    }

    return { left, top };
  };

  const showToast = useCallback((toast) => {
    setCellToast(toast);

    if (cellToastTimerRef.current) {
      clearTimeout(cellToastTimerRef.current);
    }

    cellToastTimerRef.current = setTimeout(() => setCellToast(null), 3500);
  }, []);

  const showYoyToast = useCallback(
    (anchor, key, projectedRow) => {
      const config = YOY_FIELDS[key];

      if (!config || !anchor || !projectedRow?.empId) {
        return;
      }

      const position = toastPosition(anchor);
      const currentValue = config.current(projectedRow);

      loadHistory(projectedRow.empId)
        .then((records) => {
          const priorRecord = records.find(
            (record) => !isCurrentYearRecord(record),
          );
          const priorValue = priorRecord ? config.prior(priorRecord) : 0;

          showToast({
            label: config.label,
            currentValue,
            priorValue,
            ...position,
            mode: "yoy",
            isText: false,
          });
        })
        .catch(() => {});
    },
    [loadHistory, showToast],
  );

  // Toast for any editable field that has no year-over-year mapping.
  const showChangeToast = useCallback(
    (anchor, label, priorValue, currentValue, isText) => {
      if (!anchor) {
        return;
      }

      showToast({
        label,
        currentValue,
        priorValue,
        ...toastPosition(anchor),
        mode: "prev",
        isText: !!isText,
      });
    },
    [showToast],
  );

  const openDetailPanel = useCallback(() => setDetailOpen(true), []);
  const closeDetailPanel = useCallback(() => setDetailOpen(false), []);

  // ============================================================
  // HISTORY AUTO SCROLL
  // ============================================================

  useEffect(() => {
    // The normal Annual sheet scrolls its own panel into view. The Exceptional
    // sheet mounts this same panel inside a fixed-height bottom viewport, so
    // scrolling the document here would push it below the visible screen.
    if (showHistory && !historyOnly) {
      requestAnimationFrame(() => {
        const historyPanel = document.getElementById("history-panel");
        if (historyPanel) {
          historyPanel.scrollIntoView({ behavior: "smooth", block: "end" });
        }
      });
    }
  }, [showHistory, historyOnly]);

  useEffect(
    () => () => {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
    },
    [],
  );

  // ============================================================
  // PAGINATION
  // ============================================================

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(page, 1), totalPages));
  }, [totalPages]);

  // When the parent filter changes the result set, start from page 1.
  const previousRowsLengthRef = useRef(rows.length);

  useEffect(() => {
    if (previousRowsLengthRef.current !== rows.length) {
      previousRowsLengthRef.current = rows.length;
      setCurrentPage(1);
    }
  }, [rows.length]);

  const pageRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;

    return sortedRows.slice(start, start + PAGE_SIZE);
  }, [sortedRows, currentPage]);

  const pageStart = rows.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, rows.length);

  // Unified display order — matches whichever mode is active.
  const displayRows = useMemo(
    () => (groupedRows ? flattenGroupedSections(groupedRows) : pageRows),
    [groupedRows, flattenGroupedSections, pageRows],
  );

  const flattenedGroupOrder = useMemo(() => {
    const order = new Map();

    displayRows.forEach((row, index) => order.set(row.id, index));

    return order;
  }, [displayRows]);

  // ============================================================
  // "LAST EDITED" -> JUMP TO THAT EMPLOYEE
  // ============================================================

  const handledFocusRef = useRef("");
  const [scrollTargetId, setScrollTargetId] = useState(null);
  // Rows flashed in amber after "Last Edited" so the person is easy to spot.
  // One row for a single edit; every employee of the batch for a Bulk Edit.
  const [flashRowIds, setFlashRowIds] = useState(() => new Set());
  const flashTimerRef = useRef(null);
  const [focusNotice, setFocusNotice] = useState("");
  const focusNoticeTimerRef = useRef(null);

  const showFocusNotice = (text, ms = 3500) => {
    setFocusNotice(text);

    if (focusNoticeTimerRef.current) {
      clearTimeout(focusNoticeTimerRef.current);
    }

    focusNoticeTimerRef.current = setTimeout(() => setFocusNotice(""), ms);
  };

  useEffect(() => {
    const targetIds = (
      Array.isArray(focusEmployeeIds) && focusEmployeeIds.length
        ? focusEmployeeIds
        : [focusEmployeeId]
    )
      .map((value) => String(value || "").trim())
      .filter(Boolean);
    const target = targetIds.join("|");

    if (!target) {
      handledFocusRef.current = "";
      return;
    }

    if (handledFocusRef.current === target || !rows.length) {
      return; // already handled, or rows not loaded yet (effect re-runs when they are)
    }

    const findRow = (id) => {
      const wanted = [id];

      if (id.includes(":")) {
        wanted.push(id.slice(0, id.lastIndexOf(":")));
      }

      const wantedLower = wanted.map((value) => value.toLowerCase());

      return rows.find(
        (row) =>
          wantedLower.includes(
            String(row.empId || "")
              .trim()
              .toLowerCase(),
          ) || wantedLower.includes(String(row.id).toLowerCase()),
      );
    };

    const found = new Map();

    targetIds.forEach((id) => {
      const match = findRow(id);

      if (match) {
        found.set(match.id, match);
      }
    });

    const targetRows = [...found.values()];

    handledFocusRef.current = target;

    if (!targetRows.length) {
      showFocusNotice(
        targetIds.length > 1
          ? "Those employees are hidden by the current filters."
          : "That employee is hidden by the current filters.",
      );

      onFocusEmployeeHandled?.();
      return;
    }

    // Jump to the first of them in the order the table shows.
    let firstRow = targetRows[0];

    if (!groupedRows) {
      const order = new Map();

      sortedRows.forEach((row, index) => order.set(row.id, index));

      firstRow = targetRows.reduce(
        (best, row) =>
          (order.get(row.id) ?? Infinity) < (order.get(best.id) ?? Infinity)
            ? row
            : best,
        targetRows[0],
      );

      const index = order.get(firstRow.id);

      if (index !== undefined) {
        setCurrentPage(Math.floor(index / PAGE_SIZE) + 1);
      }
    }

    const several = targetRows.length > 1;

    if (!several) {
      setHistoryRow(firstRow);
    }

    setScrollTargetId(firstRow.id);
    setFlashRowIds(new Set(targetRows.map((row) => row.id)));

    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
    }

    // A bulk edit can run over several pages, so its highlight stays longer.
    flashTimerRef.current = setTimeout(
      () => setFlashRowIds(new Set()),
      several ? 90000 : 4000,
    );

    if (several) {
      const hidden = targetIds.length - targetRows.length;

      showFocusNotice(
        `${targetRows.length} employee${targetRows.length === 1 ? "" : "s"} from the last edit highlighted` +
          (hidden > 0 ? ` (${hidden} hidden by the current filters)` : "") +
          ".",
        7000,
      );
    }

    if (!several && (showHistory || detailOpen) && firstRow.empId) {
      loadHistory(firstRow.empId).catch(() => {});
    }

    onFocusEmployeeHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusEmployeeId, focusEmployeeIds, rows, sortedRows, groupedRows]);

  // ============================================================
  // OPEN ON THE SELECTED EMPLOYEE'S PAGE
  // Coming back from the Detailed Screen (e.g. after "Save & Next" moved to someone on the next
  // page), open the page that employee is on and scroll to them instead of showing page 1.
  // Declared after the pagination effects so its page wins over their reset to page 1.
  // ============================================================

  const selectionPageRestoredRef = useRef(false);

  useEffect(() => {
    if (selectionPageRestoredRef.current || !historyRow || !sortedRows.length) {
      return;
    }

    if (!selectedFromSharedRef.current) {
      return; // default first-row selection: stay on page 1
    }

    selectionPageRestoredRef.current = true;

    const hasFocusTarget =
      Boolean(String(focusEmployeeId || "").trim()) ||
      (Array.isArray(focusEmployeeIds) && focusEmployeeIds.length > 0);

    if (hasFocusTarget) {
      return; // "Last Edited" jump decides the page
    }

    const index = sortedRows.findIndex((row) => row.id === historyRow.id);

    if (index >= 0) {
      setCurrentPage(Math.floor(index / PAGE_SIZE) + 1);
      setScrollTargetId(historyRow.id);
    }
  }, [historyRow, sortedRows, focusEmployeeId, focusEmployeeIds]);

  useEffect(
    () => () => {
      if (focusNoticeTimerRef.current) {
        clearTimeout(focusNoticeTimerRef.current);
      }

      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
    },
    [],
  );

  // Scroll the table so the target row sits in the middle of the viewport.
  useEffect(() => {
    if (!scrollTargetId) {
      return undefined;
    }

    const container = gridViewportRef.current;

    if (!container) {
      return undefined;
    }

    const frame = requestAnimationFrame(() => {
      const element = container.querySelector(
        `tr[data-row-id="${String(scrollTargetId).replace(/"/g, '\\"')}"]`,
      );

      if (!element) {
        return; // page not rendered yet; effect runs again when displayRows change
      }

      const containerRect = container.getBoundingClientRect();
      const rowRect = element.getBoundingClientRect();
      const visibleHeight =
        container.clientHeight - HEADER_HEIGHT - FOOTER_HEIGHT;

      container.scrollTop +=
        rowRect.top -
        containerRect.top -
        HEADER_HEIGHT -
        (visibleHeight - rowRect.height) / 2;

      setScrollTargetId(null);
    });

    // give up after 2s so a stale target never scrolls the table later
    const giveUp = setTimeout(() => setScrollTargetId(null), 2000);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(giveUp);
    };
  }, [scrollTargetId, currentPage, displayRows]);

  // ============================================================
  // FOCUS
  // ============================================================

  const focusCell = useCallback((rowIndex, columnKey) => {
    const element = cellRefs.current[`${rowIndex}:${columnKey}`];

    if (!element) {
      return;
    }

    element.focus();

    if (
      element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement
    ) {
      element.select();
    }
  }, []);

  // ============================================================
  // HIKE %
  // ============================================================

  const updateHikePct = useCallback(
    (row, raw) => {
      if (raw === "") {
        const changed =
          (Number(row.hikePct) || 0) !== 0 ||
          (Number(row.hikeAmount) || 0) !== 0;

        updateLinkedCells(row.id, { hikePct: "", hikeAmount: "" });

        if (changed) {
          flashSaved(`${row.id}:hikePct`);
          flashSaved(`${row.id}:hikeAmount`);
        }

        return { changed, hikeAmount: 0 };
      }

      const basePay = Number(row.currentAnnualBasePay || 0);
      // A typed Hike % is saved rounded to 2 decimals and drives the amount
      // (nearest 100, half rounds up). Cells the user did not type in never
      // reach this function (see the touched check in onBlur), so a shown
      // 14.54 can no longer overwrite a typed 27,000.
      const pct = roundPct(Number(plainNumberText(raw)) || 0);
      const amount = hikeAmountFromPct(basePay, pct);

      const changed =
        (Number(row.hikePct) || 0) !== pct ||
        (Number(row.hikeAmount) || 0) !== amount;

      updateLinkedCells(row.id, { hikePct: pct, hikeAmount: amount });

      if (changed) {
        flashSaved(`${row.id}:hikePct`);
        flashSaved(`${row.id}:hikeAmount`);
      }

      return { changed, hikeAmount: amount };
    },
    [updateLinkedCells, flashSaved],
  );

  // ============================================================
  // HIKE AMOUNT
  // ============================================================

  const updateHikeAmount = useCallback(
    (row, raw) => {
      if (raw === "") {
        const changed =
          (Number(row.hikePct) || 0) !== 0 ||
          (Number(row.hikeAmount) || 0) !== 0;

        updateLinkedCells(row.id, { hikeAmount: "", hikePct: "" });

        if (changed) {
          flashSaved(`${row.id}:hikeAmount`);
          flashSaved(`${row.id}:hikePct`);
        }

        return { changed, hikeAmount: 0 };
      }

      const basePay = Number(row.currentAnnualBasePay || 0);
      // Whole rupees only (AS-20); a pasted decimal is rounded.
      const amount = Math.round(Number(plainNumberText(raw)) || 0);
      const pct = hikePctFromAmount(basePay, amount);

      const changed =
        (Number(row.hikeAmount) || 0) !== amount ||
        (Number(row.hikePct) || 0) !== pct;

      updateLinkedCells(row.id, { hikeAmount: amount, hikePct: pct });

      if (changed) {
        flashSaved(`${row.id}:hikeAmount`);
        flashSaved(`${row.id}:hikePct`);
      }

      return { changed, hikeAmount: amount };
    },
    [updateLinkedCells, flashSaved],
  );

  // ============================================================
  // COMMIT
  // ============================================================

  const commit = useCallback(
    (row, col, raw, anchor) => {
      // Invalid number (e.g. "20000hhhhh"): save nothing, keep the old value.
      if (isNumericType(col.type) && !isValidNumericInput(raw)) {
        return;
      }

      if (col.key === "hikePct" || col.key === "hikeAmount") {
        // Left empty: nothing is saved (the database needs a number), the
        // cell goes back to its previous value, and the user is told.
        if (String(raw ?? "").trim() === "") {
          if (anchor) {
            showToast({
              mode: "error",
              message: `${col.label} cannot be empty. Enter 0 if you want no hike.`,
              ...toastPosition(anchor),
            });
          }

          return;
        }

        const outcome =
          col.key === "hikePct"
            ? updateHikePct(row, raw)
            : updateHikeAmount(row, raw);

        if (outcome.changed) {
          markEdited(`${row.id}:${col.key}`);

          if (row.id === historyRow?.id) {
            flashHistoryFields(col.key);
          }

          {
            showYoyToast(anchor, col.key, {
              ...row,
              hikeAmount: outcome.hikeAmount,
            });
          }
        }

        return;
      }

      let value = raw;

      if (isNumericType(col.type)) {
        value = numericValue(raw);

        if (WHOLE_NUMBER_FIELDS.has(col.key) && value !== "") {
          value = Math.round(value);
        }
      }

      const oldValue =
        row[col.key] === null || row[col.key] === undefined
          ? ""
          : String(row[col.key]);

      const newValue =
        value === null || value === undefined ? "" : String(value);

      if (oldValue === newValue) {
        return;
      }

      // PB set to 0 / cleared: reset Instalment to empty (it becomes
      // non-editable) in the same update.
      if (
        col.key === "allocatedPBAmount" &&
        !((Number(value) || 0) > 0) &&
        String(row.pbInstallment ?? "") !== ""
      ) {
        updateLinkedCells(
          row.id,
          { allocatedPBAmount: value, pbInstallment: "" },
          "Cell edit",
        );
        flashSaved(`${row.id}:pbInstallment`);
        markEdited(`${row.id}:pbInstallment`);
      } else {
        updateCell(row.id, col.key, value);
      }

      flashSaved(`${row.id}:${col.key}`);
      markEdited(`${row.id}:${col.key}`);

      if (row.id === historyRow?.id) {
        flashHistoryFields(col.key);
      }

      if (YOY_FIELDS[col.key]) {
        showYoyToast(anchor, col.key, { ...row, [col.key]: value });
      } else if (isNumericType(col.type)) {
        showChangeToast(
          anchor,
          col.label,
          Number(row[col.key]) || 0,
          Number(value) || 0,
          false,
        );
      } else {
        showChangeToast(anchor, col.label, oldValue, newValue, true);
      }
    },
    [
      updateCell,
      updateLinkedCells,
      flashSaved,
      markEdited,
      updateHikePct,
      updateHikeAmount,
      historyRow,
      flashHistoryFields,
      showYoyToast,
      showChangeToast,
      showToast,
    ],
  );

  // ============================================================
  // COMMIT ON BLUR / ENTER
  // ============================================================

  const cancelledCellsRef = useRef(new Set());
  // Cells the user actually typed in. Hike % / Hike Amount only save on blur
  // when typed in, so merely passing through a cell never rewrites its pair.
  const touchedCellsRef = useRef(new Set());
  const pendingDraftRef = useRef(null);
  const liveToastCellsRef = useRef(new Set());
  const commitRef = useRef(commit);

  commitRef.current = commit;

  useEffect(
    () => () => {
      const pending = pendingDraftRef.current;

      pendingDraftRef.current = null;

      if (pending) {
        commitRef.current(pending.row, pending.col, pending.raw, null);
      }
    },
    [],
  );

  // ============================================================
  // EDITABLE COLUMNS
  // ============================================================

  const editableColumns = useMemo(
    () => COLUMNS.filter((column) => column.editable),
    [],
  );

  const editableIndex = useMemo(
    () => new Map(editableColumns.map((column, index) => [column.key, index])),
    [editableColumns],
  );

  const isColumnEditable = useCallback(
    (row, column) => {
      if (!column.editable) {
        return false;
      }

      if (!sheetEditable || !access.canEditField(column.key)) {
        return false;
      }

      if (column.key === "newTitle") {
        return row.eligibleForPromotion === "Yes";
      }

      // Instalment only applies when PB for This Year is above 0.
      if (column.key === "pbInstallment") {
        return (Number(row.allocatedPBAmount) || 0) > 0;
      }

      return true;
    },
    [sheetEditable, access],
  );

  const getEditableColumnsForRow = useCallback(
    (row) =>
      editableColumns.filter(
        (column) =>
          isColumnEditable(row, column) && !viewPrefs.hidden[column.key],
      ),
    [editableColumns, isColumnEditable, viewPrefs.hidden],
  );

  // ============================================================
  // KEYBOARD NAVIGATION
  // ============================================================

  const onKeyDown = (event, rowIndex, columnKey) => {
    const currentRow = displayRows[rowIndex];

    if (!currentRow) {
      return;
    }

    if (editableIndex.get(columnKey) === undefined) {
      return;
    }

    const rowEditableColumns = getEditableColumnsForRow(currentRow);

    const currentRowColumnIndex = rowEditableColumns.findIndex(
      (column) => column.key === columnKey,
    );

    const columnDef = COLUMNS.find((item) => item.key === columnKey) || {
      key: columnKey,
      editable: false,
    };

    const maxRow = displayRows.length - 1;
    const target = event.target;

    const atStart =
      !("selectionStart" in target) || target.selectionStart === 0;

    const atEnd =
      !("selectionEnd" in target) ||
      target.selectionEnd ===
        (target.value !== undefined ? target.value.length : 0);

    if (event.key === "Enter") {
      if (target instanceof HTMLTextAreaElement && !event.shiftKey) {
        return;
      }

      event.preventDefault();

      // Enter works like Tab: next editable cell to the right in the same row
      // (Shift+Enter: left). At the end of a row it continues on the next
      // (previous) row, in the same column order shown on screen.
      const direction = event.shiftKey ? -1 : 1;
      const tabColumnsOf = (row) =>
        orderedColumns.filter(
          (column) =>
            !FROZEN_KEYS.has(column.key) && isColumnEditable(row, column),
        );
      const canFocus = (targetRow, key) =>
        Boolean(cellRefs.current[`${targetRow}:${key}`]);

      let navRow = rowIndex;
      let navColumns = tabColumnsOf(currentRow);
      let navIndex =
        navColumns.findIndex((column) => column.key === columnKey) + direction;

      while (navRow >= 0 && navRow <= maxRow) {
        while (navIndex >= 0 && navIndex < navColumns.length) {
          if (canFocus(navRow, navColumns[navIndex].key)) {
            const nextRowIndex = navRow;
            const nextKey = navColumns[navIndex].key;

            // Save the value of this cell first (blur runs the same commit
            // as clicking away), then move to the next cell.
            target.blur();
            setTimeout(() => focusCell(nextRowIndex, nextKey), 0);
            return;
          }

          navIndex += direction;
        }

        navRow += direction;

        if (navRow < 0 || navRow > maxRow) {
          break;
        }

        navColumns = tabColumnsOf(displayRows[navRow]);
        navIndex = direction === 1 ? 0 : navColumns.length - 1;
      }

      // No next editable cell: blur commits through the existing onBlur handler.
      target.blur();
      return;
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();

      const nextRowIndex =
        event.key === "ArrowDown"
          ? Math.min(maxRow, rowIndex + 1)
          : Math.max(0, rowIndex - 1);
      const nextRow = displayRows[nextRowIndex];

      if (nextRow && isColumnEditable(nextRow, columnDef)) {
        focusCell(nextRowIndex, columnKey);
      }

      return;
    }

    if (
      event.key === "ArrowRight" &&
      atEnd &&
      currentRowColumnIndex >= 0 &&
      currentRowColumnIndex < rowEditableColumns.length - 1
    ) {
      event.preventDefault();
      focusCell(rowIndex, rowEditableColumns[currentRowColumnIndex + 1].key);
      return;
    }

    if (event.key === "ArrowLeft" && atStart && currentRowColumnIndex > 0) {
      event.preventDefault();
      focusCell(rowIndex, rowEditableColumns[currentRowColumnIndex - 1].key);
      return;
    }

    if (event.key === "Escape") {
      // Cancel the in-progress edit: the blur handler drops the draft.
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        cancelledCellsRef.current.add(`${currentRow.id}:${columnKey}`);
      }

      target.blur();
    }
  };

  // ============================================================
  // ROW OPEN / SELECT
  // ============================================================

  const openRow = useCallback(
    (row) => {
      setHistoryRow(row);

      // Re-selecting after a failed fetch retries it.
      if ((showHistory || detailOpen) && row?.empId) {
        loadHistory(row.empId).catch(() => {});
      }
    },
    [showHistory, detailOpen, loadHistory],
  );

  const retryHistory = useCallback(() => {
    if (historyRow?.empId) {
      loadHistory(historyRow.empId).catch(() => {});
    }
  }, [historyRow, loadHistory]);

  // Focusing any editable cell also selects that employee's row.
  const selectRowForEdit = useCallback((row) => {
    setHistoryRow((previous) => (previous?.id === row.id ? previous : row));
  }, []);

  const handleCellClick = useCallback(
    (row, editable) => {
      if (!editable) {
        openRow(row);
        return;
      }

      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }

      clickTimerRef.current = setTimeout(() => {
        openRow(row);
        clickTimerRef.current = null;
      }, 220);
    },
    [openRow],
  );

  const handleEditableDoubleClick = useCallback(
    (event, rowIndex, columnKey) => {
      event.stopPropagation();

      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
        clickTimerRef.current = null;
      }

      focusCell(rowIndex, columnKey);
    },
    [focusCell],
  );

  // ============================================================
  // RENDER CELL
  // ============================================================

  // Values that mean "nothing set" - an edited cell holding these is not
  // coloured like a real edit.
  const isNeutralValue = (value) => {
    if (value === null || value === undefined) return true;
    const text = String(value).trim().toLowerCase();
    if (text === "" || ["no", "na", "n/a", "none", "-"].includes(text)) {
      return true;
    }
    const num = Number(plainNumberText(text));
    return Number.isFinite(num) && num === 0;
  };

  // Edited / filled cell: any input that holds a real value (not 0 / No /
  // blank) is tinted peach - whether it was typed this session, saved in an
  // earlier session, or came pre-filled from the data. Only the input box is
  // tinted, not the whole cell.
  const draftClass = (cellKey, isBlinking, value) =>
    cn(
      !isNeutralValue(value)
        ? "border-[#d9822b] bg-[#ffe0c2] font-bold text-[#111827]"
        : "border-[#d1d5db] bg-white text-[#111827]",
      "focus:border-[#102a43] focus:bg-white focus:outline focus:outline-1 focus:outline-[#102a43] focus:ring-0",
      isBlinking && "appraisal-cell-blink",
    );

  const renderCellContent = (row, col, rowIndex) => {
    const cellKey = `${row.id}:${col.key}`;
    const isEditable = isColumnEditable(row, col);
    const displayValue = formatValue(row, col);
    const isBlinking = lastEditedKey === cellKey;
    const wraps = wrapOf(col.key);

    if (col.computed && MERGED_PCT[col.key]) {
      // Amount on top, % underneath (smaller, grey) — one "Amount / %" column.
      const pctCol = COLUMNS.find((c) => c.key === MERGED_PCT[col.key]);
      const pctText = pctCol ? formatValue(row, pctCol) : "";
      return (
        <div
          className="flex min-h-[30px] h-auto w-full flex-col items-end justify-center gap-px overflow-hidden px-2 py-[2px] text-right tabular-nums"
          title="Calculated automatically"
        >
          <span className="block max-w-full truncate text-[12.25px] font-semibold leading-tight text-[#111827]">
            {col.type === "currency"
              ? displayValue.replace(/^₹\s?/, "")
              : displayValue}
          </span>
          <span className="block max-w-full truncate text-[10.5px] font-semibold leading-tight text-[#6b7a8f]">
            {pctText}
          </span>
        </div>
      );
    }

    if (col.computed) {
      return (
        <div
          className={cn(
            "flex min-h-[30px] h-auto w-full items-center justify-end overflow-hidden",
            "px-2 py-1 leading-tight text-right",
            "text-[12.25px] font-semibold tabular-nums",
            modified[cellKey] ? "text-slate-900" : "text-[#111827]",
          )}
          title="Calculated automatically"
        >
          <span className={wraps ? "break-words" : "block truncate"}>
            {col.type === "currency"
              ? displayValue.replace(/^₹\s?/, "")
              : displayValue}
          </span>
        </div>
      );
    }

    // EMPLOYEE CELL (single sticky column) — "id - name" on top, designation below.
    if (col.key === "name") {
      return (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            if (exceptionalMode && onEmployeeOpen) {
              onEmployeeOpen(row);
              return;
            }
            openRow(row);
            openDetailPanel();
          }}
          className="flex min-h-[30px] h-auto w-full min-w-0 flex-col items-start justify-center overflow-hidden px-2 py-[3px] text-left"
          title={`${row.empId} - ${row.name}${row.designation ? ` · ${row.designation}` : ""}`}
        >
          <span className="flex max-w-full min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span
              className={cn(
                "block min-w-0 max-w-full text-[12.25px] font-extrabold leading-tight text-[#1559a6] hover:underline",
                wraps ? "break-words" : "truncate",
              )}
            >
              {row.empId} - {row.name}
            </span>
            {taggedColumns.map((tagCol) => {
              const tagText = tagValueOf(row, tagCol);
              return tagText ? (
                <span
                  key={tagCol.key}
                  title={`${tagCol.label}: ${tagText}`}
                  className="max-w-full shrink-0 truncate rounded-[4px] border border-[#86d5a4] bg-[#e3f6ea] px-1.5 py-px text-[9.5px] font-bold leading-tight text-[#14793f]"
                >
                  {tagText}
                </span>
              ) : null;
            })}
          </span>

          <span
            className={cn(
              "mt-px block max-w-full text-[10.5px] font-normal leading-tight text-[#556880]",
              wraps ? "break-words" : "truncate",
            )}
          >
            {row.designation || "—"}
          </span>
        </button>
      );
    }

    if (!isEditable) {
      const rawText =
        col.key === "pbInstallment" &&
        !((Number(row.allocatedPBAmount) || 0) > 0)
          ? ""
          : row[col.key] !== null && row[col.key] !== undefined
            ? String(row[col.key])
            : "";

      const isMoney = col.type === "currency";
      // Manager Rating: show the description next to the number, e.g.
      // "3 - Meets Expectation" (the stored value stays 1-5).
      const ratingLabel =
        col.key === "managerRating" ? MANAGER_RATING_LABELS[rawText] : "";
      const text = isMoney
        ? displayValue.replace(/^₹\s?/, "")
        : ratingLabel
          ? `${rawText} - ${ratingLabel}`
          : rawText;

      // Manager / Client Manager Feedback: one line only, except on the active
      // (selected / highlighted) row, where up to 3 lines are shown and longer
      // text scrolls up / down inside the cell.
      const isFeedback =
        col.key === "clientManager" || col.key === "managerFeedback";
      const feedbackOpen = isFeedback && historyRow?.id === row.id;
      const showWrapped = isFeedback ? feedbackOpen : wraps;

      return (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openRow(row);
          }}
          className={cn(
            "flex min-h-[30px] h-auto w-full min-w-0 items-center overflow-hidden px-2 py-[3px]",
            "text-[12.25px] font-semibold text-[#111827] leading-tight",
            isMoney ? "justify-end text-right tabular-nums" : "text-left",
          )}
          title={text}
        >
          <span
            className={
              feedbackOpen
                ? "block w-full min-w-0 overflow-y-auto break-words"
                : showWrapped
                  ? "break-words"
                  : "block min-w-0 max-w-full truncate"
            }
            style={
              feedbackOpen
                ? { maxHeight: "3.75em", scrollbarWidth: "thin" }
                : undefined
            }
          >
            {text}
          </span>
        </button>
      );
    }

    if (col.type === "enum") {
      // The value the dropdown actually shows (stored value, or the display
      // default). The edited colour must follow THIS value, not the raw
      // stored one, or a defaulted "1" Instalment stays white.
      const enumShown = String(
        row[col.key] !== null &&
          row[col.key] !== undefined &&
          row[col.key] !== ""
          ? row[col.key]
          : col.key === "eligibleForPromotion"
            ? "No"
            : // Instalment defaults to 1 when PB > 0, else 0 (display only).
              col.key === "pbInstallment"
              ? defaultInstallment(row)
              : "",
      );

      return (
        <div className="flex min-h-[30px] w-full items-center px-1.5 py-[2px]">
          <select
            ref={(element) => {
              cellRefs.current[`${rowIndex}:${col.key}`] = element;
            }}
            value={enumShown}
            onMouseDown={(event) => {
              // New Title: a designation that is not mapped in Designation
              // Master gets the sheet's error popup instead of a dropdown.
              if (col.key !== "newTitle") return;
              const rule = getNewTitleRule(row);
              if (!rule.ok) {
                event.preventDefault();
                event.currentTarget.blur();
                setDesignationPopupMessage(rule.message);
              }
            }}
            onFocus={() => {
              setActive(`${rowIndex}:${col.key}`);
              selectRowForEdit(row);
            }}
            onBlur={() => setActive(null)}
            onKeyDown={(event) => {
              if (
                col.key === "newTitle" &&
                (event.key === " " || event.key === "F4") &&
                !getNewTitleRule(row).ok
              ) {
                event.preventDefault();
                setDesignationPopupMessage(getNewTitleRule(row).message);
                return;
              }
              onKeyDown(event, rowIndex, col.key);
            }}
            onDoubleClick={(event) =>
              handleEditableDoubleClick(event, rowIndex, col.key)
            }
            onChange={(event) => {
              const value = event.target.value;
              const anchor = event.currentTarget;

              if (col.key === "eligibleForPromotion" && value === "No") {
                updateLinkedCells(
                  row.id,
                  { eligibleForPromotion: "No", newTitle: null },
                  "Cell edit",
                );

                flashSaved(cellKey);
                markEdited(cellKey);

                flashSaved(`${row.id}:newTitle`);
                markEdited(`${row.id}:newTitle`);

                if (row.id === historyRow?.id) {
                  flashHistoryFields("eligibleForPromotion");
                  flashHistoryFields("newTitle");
                }

                showChangeToast(
                  anchor,
                  col.label,
                  String(row[col.key] || ""),
                  "No",
                  true,
                );

                return;
              }

              // Promotion = Yes requires a designation/New Title. Keep the
              // validation attached to the field instead of showing an alert.
              if (col.key === "eligibleForPromotion" && value === "Yes") {
                updateLinkedCells(
                  row.id,
                  {
                    eligibleForPromotion: "Yes",
                    newTitle: row.newTitle || null,
                  },
                  "Cell edit",
                );
                flashSaved(cellKey);
                markEdited(cellKey);

                if (row.id === historyRow?.id) flashHistoryFields(col.key);

                showChangeToast(
                  anchor,
                  col.label,
                  String(row[col.key] || ""),
                  "Yes",
                  true,
                );

                return;
              }

              // Promotion=Yes requires a designation. Keep this as a
              // dedicated field validation alert, separate from normal edit toasts.
              if (
                col.key === "newTitle" &&
                row.eligibleForPromotion === "Yes" &&
                String(value).trim() === ""
              ) {
                setActive(cellKey);
                setDesignationPopupMessage(
                  "Designation is required when Promotion is Yes. Please select a designation before continuing.",
                );
                return;
              }

              updateCell(row.id, col.key, value);

              flashSaved(cellKey);
              markEdited(cellKey);

              if (row.id === historyRow?.id) {
                flashHistoryFields(col.key);
              }

              showChangeToast(
                anchor,
                col.label,
                String(row[col.key] || ""),
                value,
                true,
              );
            }}
            className={cn(
              "h-[26px] w-full cursor-pointer rounded-[6px] border px-1 text-[12.25px] font-semibold outline-none",
              draftClass(cellKey, isBlinking, enumShown),
              col.key === "newTitle" &&
                row.eligibleForPromotion === "Yes" &&
                !row.newTitle &&
                "border-red-500 bg-red-50 focus:border-red-600 focus:ring-red-200",
            )}
            required={
              col.key === "newTitle" && row.eligibleForPromotion === "Yes"
            }
            aria-required={
              col.key === "newTitle" && row.eligibleForPromotion === "Yes"
            }
            title={
              col.key === "newTitle" &&
              row.eligibleForPromotion === "Yes" &&
              !row.newTitle
                ? "Designation is required when Promotion is Yes"
                : undefined
            }
          >
            {col.key !== "eligibleForPromotion" && (
              <option value="">Select... *</option>
            )}

            {(col.key === "newTitle"
              ? (() => {
                  const list = getNewTitleRule(row).options || [];
                  const cur = String(row.newTitle || "");
                  return cur && !list.includes(cur) ? [cur, ...list] : list;
                })()
              : col.options || []
            ).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}

            {/* {(col.options || []).map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))} */}
          </select>
          {col.key === "newTitle" &&
            row.eligibleForPromotion === "Yes" &&
            !row.newTitle && (
              <span
                className="ml-1 shrink-0 text-[10px] font-semibold text-red-600"
                role="alert"
              >
                Required
              </span>
            )}
        </div>
      );
    }

    let storedValue = String(
      row[col.key] !== null && row[col.key] !== undefined ? row[col.key] : "",
    );

    // Hike % and Hike Amount always mirror each other: the cell that is NOT
    // being typed in is derived from the other one (live while typing, and
    // fresh whenever the cursor lands in it).
    if (col.key === "hikePct" || col.key === "hikeAmount") {
      const basePay = Number(row.currentAnnualBasePay || 0);
      const otherKey = col.key === "hikePct" ? "hikeAmount" : "hikePct";
      const otherRaw = row[otherKey];
      const other = Number(plainNumberText(otherRaw ?? ""));

      if (
        basePay &&
        String(otherRaw ?? "").trim() !== "" &&
        Number.isFinite(other)
      ) {
        if (col.key === "hikePct") {
          storedValue = String(hikePctFromAmount(basePay, other));
        }
      }
    }

    // Shared "user typed something" bookkeeping. Runs per keystroke but only
    // touches refs (and the one-time preview toast), never grid state.
    const noteDraft = (value, element) => {
      touchedCellsRef.current.add(cellKey);
      pendingDraftRef.current = { row, col, raw: value };

      const isHike = col.key === "hikePct" || col.key === "hikeAmount";

      if (
        !liveToastCellsRef.current.has(cellKey) &&
        String(storedValue) !== String(value) &&
        // An emptied hike cell gets the "cannot be empty" alert on leaving,
        // not a "new value" preview.
        !(isHike && String(value).trim() === "") &&
        (!isNumericType(col.type) || isValidNumericInput(value))
      ) {
        liveToastCellsRef.current.add(cellKey);
        if (YOY_FIELDS[col.key]) {
          showYoyToast(element, col.key, { ...row, [col.key]: value });
        } else if (isNumericType(col.type)) {
          showChangeToast(
            element,
            col.label,
            Number(storedValue) || 0,
            Number(value) || 0,
            false,
          );
        } else {
          showChangeToast(
            element,
            col.label,
            String(storedValue),
            String(value),
            true,
          );
        }
      }
    };

    // Runs when the cell is left (Enter / Tab / click away): the one place a
    // typed value is saved and that row is recalculated.
    const finishEdit = (raw, element) => {
      setActive(null);

      pendingDraftRef.current = null;
      liveToastCellsRef.current.delete(cellKey);

      const touched = touchedCellsRef.current.delete(cellKey);

      // Escape pressed: discard the draft instead of saving it.
      if (cancelledCellsRef.current.delete(cellKey)) {
        return;
      }

      // Hike % / Hike Amount: save only what the user typed. The other cell
      // just shows a derived value and must not be committed back as if it
      // had been typed.
      if ((col.key === "hikePct" || col.key === "hikeAmount") && !touched) {
        return;
      }

      commit(row, col, raw, element);
    };

    if (col.type === "textarea") {
      return (
        <DraftTextareaCell
          inputRef={(element) => {
            cellRefs.current[`${rowIndex}:${col.key}`] = element;
          }}
          storedValue={storedValue}
          wraps={wraps}
          onFocusCell={() => {
            setActive(`${rowIndex}:${col.key}`);
            selectRowForEdit(row);
          }}
          onDraft={noteDraft}
          onCommit={finishEdit}
          onKeyDown={(event) => onKeyDown(event, rowIndex, col.key)}
          onDoubleClick={(event) =>
            handleEditableDoubleClick(event, rowIndex, col.key)
          }
          className={cn(
            "min-h-[30px] w-full resize-none overflow-hidden rounded-[6px] border px-1.5 py-[5px] text-[12.25px] font-semibold leading-tight outline-none",
            !wraps && "whitespace-nowrap",
            draftClass(cellKey, isBlinking, row[col.key]),
          )}
        />
      );
    }

    const isMonthColumn = col.key === "monthRB" || col.key === "monthPB";

    return (
      <DraftInputCell
        inputRef={(element) => {
          cellRefs.current[`${rowIndex}:${col.key}`] = element;
        }}
        inputType={col.type === "date" ? "date" : "text"}
        numeric={isNumericType(col.type)}
        idleValue={
          isNumericType(col.type)
            ? formatEditableNumeric(storedValue, col.type)
            : storedValue
        }
        storedValue={storedValue}
        selectOnFocus={col.type !== "date"}
        saving={saving[cellKey] !== undefined}
        getPayError={
          PAY_FLOOR_FIELDS[col.key]
            ? (raw) => payFloorMessage(row, col.key, raw, !!modified[cellKey])
            : undefined
        }
        // Whole-rupee amounts (WHOLE_NUMBER_FIELDS): a "." is simply not typed.
        rejectChange={(value) =>
          WHOLE_NUMBER_FIELDS.has(col.key) && /[.]/.test(value)
        }
        onMouseDown={(event) => {
          if (col.key !== "newTitle") return;

          const rule = getNewTitleRule(row);

          if (!rule.ok) {
            event.preventDefault();
            setDesignationPopupMessage(rule.message);
          }
        }}
        onFocusCell={(event) => {
          setActive(`${rowIndex}:${col.key}`);
          selectRowForEdit(row);

          if (col.key === "newTitle") {
            const rule = getNewTitleRule(row);

            if (!rule.ok) {
              setDesignationPopupMessage(rule.message);
              event.currentTarget.blur();
              return true;
            }
          }

          touchedCellsRef.current.delete(cellKey);

          if (TYPING_POPUP_FIELDS[col.key]) {
            typingAnchorRef.current = event.currentTarget;
            setTypingClosed(false);
            setTyping({ rowId: row.id, colKey: col.key, raw: storedValue });
            if (row.empId) loadHistory(row.empId).catch(() => {});
          }

          return false;
        }}
        onDraft={(value, element) => {
          if (TYPING_POPUP_FIELDS[col.key]) {
            setTyping({ rowId: row.id, colKey: col.key, raw: value });
          }
          noteDraft(value, element);
        }}
        onCommit={(raw, element) => {
          if (TYPING_POPUP_FIELDS[col.key]) {
            setTyping(null);
            setTypingClosed(false);
          }
          finishEdit(raw, element);
        }}
        onKeyDown={(event) => onKeyDown(event, rowIndex, col.key)}
        onDoubleClick={(event) =>
          handleEditableDoubleClick(event, rowIndex, col.key)
        }
        baseClass={cn(
          "h-[26px] w-full rounded-[6px] border px-1.5 text-[12.25px] font-semibold outline-none",
          draftClass(cellKey, isBlinking, row[col.key]),
          isNumericType(col.type) && "text-right font-medium tabular-nums",
          isMonthColumn && "text-center",
        )}
      />
    );
  };

  // ============================================================
  // RENDER ONE DATA ROW
  // ============================================================

  const renderDataRow = (row, rowIndex) => {
    const isSelectedRow = historyRow?.id === row.id;
    const isFlashRow = flashRowIds.has(row.id);

    return (
      <tr
        key={row.id}
        data-row-id={row.id}
        className={cn("group", isSelectedRow && "appraisal-sel")}
        style={{ minHeight: CELL_MIN_HEIGHT }}
      >
        <td
          className={cn(
            "sticky left-0 border-r border-b border-[#dde3ec] p-0 align-middle",
            cellBackground({
              kind: "master",
              rowIndex,
              flash: isFlashRow,
            }),
          )}
          style={{
            position: "sticky",
            left: 0,
            width: SELECT_WIDTH,
            minWidth: SELECT_WIDTH,
            maxWidth: SELECT_WIDTH,
            minHeight: CELL_MIN_HEIGHT,
            zIndex: 20,
            boxShadow: "none",
          }}
          onClick={() => openRow(row)}
        >
          <div className="flex min-h-[30px] h-full items-center justify-center">
            <Checkbox
              checked={!!selected[row.id]}
              onCheckedChange={(value) => toggleSelected(row.id, !!value)}
              aria-label={`Select ${row.name}`}
              onClick={(event) => event.stopPropagation()}
              className="size-3.5"
            />
          </div>
        </td>

        {orderedColumns.map((col) => {
          const isName = col.key === "name";
          const isFrozen = isName;

          const width = widthOf(col);
          const isEditable = isColumnEditable(row, col);
          const kind = col.computed ? "calc" : isEditable ? "input" : "master";

          return (
            <td
              key={col.key}
              className={cn(
                isFrozen && "sticky",
                "border-r border-b border-[#dde3ec] p-0 align-middle",
                isFrozen && "border-r-[#c9d8ec]",
                cellBackground({
                  kind,
                  rowIndex,
                  flash: isFlashRow,
                }),
              )}
              style={{
                position: isFrozen ? "sticky" : "relative",
                ...(isFrozen ? { left: frozenLeftOf(col.key) } : {}),
                width,
                minWidth: width,
                maxWidth: width,
                minHeight: CELL_MIN_HEIGHT,
                boxSizing: "border-box",
                // A PB / RB note longer than the 120px cell runs into the next
                // cell's empty lower band, so this cell sits above its neighbour.
                zIndex: isFrozen
                  ? 30
                  : PAY_FLOOR_FIELDS[col.key] &&
                      active === `${rowIndex}:${col.key}`
                    ? 25
                    : 1,
                boxShadow:
                  isName && isSelectedRow
                    ? "inset 3px 0 0 #102a43"
                    : isFrozen
                      ? "6px 0 8px -6px rgba(16,42,67,.25)"
                      : "none",
              }}
              onClick={() => handleCellClick(row, isEditable)}
            >
              <div className="relative min-h-[30px] h-auto w-full">
                {renderCellContent(row, col, rowIndex)}
              </div>
            </td>
          );
        })}
      </tr>
    );
  };

  // ============================================================
  // RENDER GROUPED SECTIONS
  // ============================================================

  const renderGroupedSections = useCallback(
    (sections) =>
      sections.map((section) => (
        <Fragment key={section.key}>
          <tr
            className="cursor-pointer bg-[#dbe6f3]"
            onClick={() =>
              setCollapsedGroups((previous) => ({
                ...previous,
                [section.key]: !previous[section.key],
              }))
            }
            title={
              collapsedGroups[section.key]
                ? "Click to expand"
                : "Click to collapse"
            }
          >
            <td
              colSpan={orderedColumns.length + 1}
              className="border-b border-[#b9cbe0] p-0"
            >
              <div
                className={cn(
                  "sticky left-0 inline-flex min-h-[28px] max-w-max items-center whitespace-nowrap px-2.5 py-1.5 text-left text-[12px] font-bold text-[#173b63]",
                  section.level > 0 && "pl-5",
                )}
              >
                <span>
                  {collapsedGroups[section.key] ? "▸ " : "▾ "}
                  {section.groupKey
                    ? `${
                        GRID_COLUMNS.find(
                          (column) => column.key === section.groupKey,
                        )?.label || ""
                      }: ${section.label}`
                    : section.label}
                </span>

                <span className="ml-2 font-normal text-slate-500">
                  ({section.rows.length} employee
                  {section.rows.length === 1 ? "" : "s"})
                </span>
              </div>
            </td>
          </tr>

          {collapsedGroups[section.key]
            ? null
            : section.children
              ? renderGroupedSections(section.children)
              : section.rows.map((row) =>
                  renderDataRow(
                    row,
                    flattenedGroupOrder.get(row.id) !== undefined
                      ? flattenedGroupOrder.get(row.id)
                      : 0,
                  ),
                )}
        </Fragment>
      )),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      renderDataRow,
      flattenedGroupOrder,
      orderedColumns.length,
      collapsedGroups,
    ],
  );

  // ============================================================
  // SELECT ALL (acts on the rows currently shown)
  // ============================================================

  const visibleSelectedCount = displayRows.filter(
    (row) => selected[row.id],
  ).length;

  const allSelected =
    displayRows.length > 0 && visibleSelectedCount === displayRows.length;

  const headerChecked = allSelected
    ? true
    : visibleSelectedCount > 0
      ? "indeterminate"
      : false;

  // ============================================================
  // PAGE BUTTONS
  // ============================================================

  const pageButtons = Array.from(
    { length: Math.min(totalPages, 7) },
    (_, index) => {
      let page = index + 1;

      if (totalPages > 7) {
        if (currentPage <= 4) {
          page = index + 1;
        } else if (currentPage >= totalPages - 3) {
          page = totalPages - 6 + index;
        } else {
          page = currentPage - 3 + index;
        }
      }

      return page;
    },
  );

  const labelOfGroups = (list) =>
    list
      .map((group) => {
        const column = GRID_COLUMNS.find((item) => item.key === group.key);

        return column
          ? `${column.label}${group.dir === "desc" ? " ↓" : group.dir === "asc" && list === sortList ? " ↑" : ""}`
          : "";
      })
      .filter(Boolean)
      .join(" → ");

  const groupOnlyLabel = labelOfGroups(groupBy);
  const sortOnlyLabel = labelOfGroups(sortList);
  const groupByColumnLabel = [groupOnlyLabel, sortOnlyLabel]
    .filter(Boolean)
    .join(" · ");

  // ============================================================
  // MY VIEW OBJECT PASSED TO THE "MORE" TAB
  // ============================================================

  const viewForPanel = {
    columns: allColumns,
    hidden: viewPrefs.hidden,
    density: viewPrefs.density,
    wrapOf,
    onToggleShow: toggleShow,
    onToggleWrap: toggleWrap,
    tag: viewPrefs.tag || {},
    onToggleTag: toggleTag,
    onDensity: setDensity,
    widthsSet: GRID_COLUMNS.filter(
      (column) =>
        columnWidths[column.key] !== undefined &&
        columnWidths[column.key] !== getWidth(column),
    ).length,
    filterCount: Object.values(filters || {}).filter(Boolean).length,
    sortLabel: groupByColumnLabel,
  };

  // ============================================================
  // TOAST TEXT
  // ============================================================

  const toastParts = cellToast
    ? (() => {
        if (cellToast.mode === "error") {
          return { error: true, message: cellToast.message };
        }

        const diff = cellToast.currentValue - cellToast.priorValue;
        const change = computeHistoryChange(
          cellToast.currentValue,
          cellToast.priorValue,
        );
        const hasPrior = !!cellToast.priorValue;
        const suffix = cellToast.mode === "prev" ? "vs previous" : "YoY";

        if (cellToast.isText) {
          return {
            valueText: `"${cellToast.currentValue || "—"}"`,
            text: cellToast.priorValue
              ? `was "${cellToast.priorValue}"`
              : "set for this cycle",
            down: false,
          };
        }

        return {
          valueText: formatHistoryNumber(cellToast.currentValue),
          text: hasPrior
            ? `${diff >= 0 ? "+" : ""}${formatHistoryNumber(diff)} (${change.label} ${suffix})`
            : "new this cycle",
          down: hasPrior && change.tone === "down",
        };
      })()
    : null;

  // ---- small history pop-up while typing ----
  useEffect(() => {
    if (!typing) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setTyping(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [typing]);

  const typingPopup = (() => {
    if (!typing || typingClosed) return null;
    // Not shown while the History panel (Show History) or the employee side
    // panel is open: those already show the same history.
    if (showHistory || detailOpen) return null;
    const baseRow = rows.find((item) => item.id === typing.rowId);
    if (!baseRow) return null;

    const pbFloor = Number(baseRow.pbToBePaid) || 0;
    const rbFloor = Number(baseRow.rbToBePaid) || 0;
    const basePay = Number(baseRow.currentAnnualBasePay) || 0;
    const rawText = plainNumberText(typing.raw ?? "");
    const entered = Number(rawText);
    const valid = rawText !== "" && Number.isFinite(entered);

    // The current cycle column is live: it already includes what is typed.
    const draft = { ...baseRow };
    if (valid) {
      if (typing.colKey === "hikePct") {
        draft.hikePct = entered;
        draft.hikeAmount = (basePay * entered) / 100;
      } else if (typing.colKey === "hikeAmount") {
        draft.hikeAmount = entered;
        draft.hikePct = basePay ? (entered / basePay) * 100 : 0;
      } else if (typing.colKey === "allocatedPBAmount") {
        draft.allocatedPBAmount = Math.max(entered, pbFloor);
      } else if (typing.colKey === "newRB") {
        draft.newRB = Math.max(entered, rbFloor);
      } else {
        draft[typing.colKey] = entered;
      }
    }

    const state = historyByEmpId[String(baseRow.empId || "").trim()];
    const records = buildHistoryView(
      state?.data || [],
      draft,
      cycleDisplayNameForEmployee(baseRow),
    );

    let warning = "";
    if (valid && typing.colKey === "allocatedPBAmount" && entered < pbFloor) {
      warning = `entered ${formatHistoryNumber(entered)} is less → ${formatHistoryNumber(pbFloor)} paid`;
    }
    if (valid && typing.colKey === "newRB" && entered < rbFloor) {
      warning = `entered ${formatHistoryNumber(entered)} is less → ${formatHistoryNumber(rbFloor)} paid`;
    }

    return {
      employeeName: baseRow.name,
      records,
      highlightKey: TYPING_POPUP_FIELDS[typing.colKey],
      paid: {
        pb: pbFloor,
        pbMonth: baseRow.monthPB,
        rb: rbFloor,
        rbMonth: baseRow.monthRB,
        typing:
          typing.colKey === "allocatedPBAmount"
            ? "pb"
            : typing.colKey === "newRB"
              ? "rb"
              : "",
        warning,
      },
      criteria: baseRow.targetPBCriteria,
      loading: !state || state.loading,
      error: state?.error || "",
    };
  })();

  const notesContext = liveHistoryRow
    ? `${liveHistoryRow.name} (${liveHistoryRow.empId}) · ${currentCycleName}`
    : `Appraisal Sheet · ${CURRENT_APPRAISAL_YEAR}`;

  // ============================================================
  // FIT TO SCREEN
  // The grid takes exactly the room left under the budget bar / toolbar, so
  // the footer (Showing ... / pagination) always stays on screen.
  // ============================================================

  const gridRootRef = useRef(null);
  const [fitHeight, setFitHeight] = useState(null);

  useLayoutEffect(() => {
    const el = gridRootRef.current;
    if (!el) return undefined;

    const BOTTOM_GAP = 12; // matches the page's bottom padding
    let frame = 0;

    const measure = () => {
      frame = 0;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const next = Math.max(
        360,
        Math.floor(window.innerHeight - top - BOTTOM_GAP),
      );
      setFitHeight((previous) =>
        previous !== null && Math.abs(previous - next) < 2 ? previous : next,
      );
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("resize", schedule);

    // The grid's top edge moves whenever something ABOVE it changes height or
    // appears / disappears (alerts and notices, filter chips, the budget bar,
    // the header). The page keeps a minimum height of the screen, so the
    // <body> size alone does not change when that content shrinks - watch the
    // content above the grid directly.
    let resizeObserver = null;
    const watched = new Set();

    const watchAbove = () => {
      if (!resizeObserver) return;
      for (
        let node = el;
        node && node !== document.body;
        node = node.parentElement
      ) {
        for (
          let sib = node.previousElementSibling;
          sib;
          sib = sib.previousElementSibling
        ) {
          if (!watched.has(sib)) {
            watched.add(sib);
            resizeObserver.observe(sib);
          }
        }
      }
    };

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(schedule);
      resizeObserver.observe(document.body);
      watchAbove();
    }

    let mutationObserver = null;
    if (typeof MutationObserver !== "undefined") {
      mutationObserver = new MutationObserver(() => {
        watchAbove();
        schedule();
      });
      // Siblings above the grid (or above its ancestors) being added/removed.
      for (let node = el.parentElement; node; node = node.parentElement) {
        mutationObserver.observe(node, { childList: true });
        if (node === document.body) break;
      }
    }

    return () => {
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      if (resizeObserver) resizeObserver.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
    };
  }, []);

  // ============================================================
  // MAIN UI
  // ============================================================

  return (
    <div
      ref={gridRootRef}
      className={cn(
        "relative flex min-h-0 w-full flex-row overflow-hidden rounded-[12px] border border-[#e5e7eb] bg-white",
        historyOnly && "appraisal-history-only flex-col",
        viewPrefs.density === "compact" && "appraisal-compact",
      )}
      style={{
        height: historyOnly ? "190px" : fitHeight ? `${fitHeight}px` : "calc(100vh - 126px)",
        flexDirection: historyOnly ? "column" : "row",
        isolation: "isolate",
        fontFamily: APPRAISAL_FONT,
      }}
    >
      <style>{GRID_STYLES}</style>
      {historyOnly && (
        <style>{`
          /* The History panel is nested several wrappers below gridRootRef.
             Do not assume it is a direct child: hide the grid's other content
             and pin the real panel to the compact history-only viewport. */
          .appraisal-history-only {
            display: block !important;
            position: relative !important;
            width: 100% !important;
            height: 190px !important;
            min-height: 0 !important;
          }
          .appraisal-history-only * {
            visibility: hidden !important;
          }
          .appraisal-history-only #history-panel,
          .appraisal-history-only #history-panel * {
            visibility: visible !important;
          }
          .appraisal-history-only #history-panel {
            display: block !important;
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            height: 190px !important;
            min-height: 0 !important;
            z-index: 5 !important;
          }
        `}</style>
      )}

      {/* Sheet message popup: replaces the browser alert, same font and colours as the sheet */}
      {designationPopupMessage &&
        createPortal(
          <div
            className="fixed inset-0 flex items-start justify-center bg-[#102a43]/20 px-4 pt-[18vh]"
            style={{ zIndex: 2147483000, fontFamily: APPRAISAL_FONT }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setDesignationPopupMessage("");
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-label="Message"
              className="relative w-full max-w-[420px] rounded-md border border-[#d5dce5] bg-white py-4 pl-5 pr-12 text-[13px] leading-[1.5] text-[#111827] shadow-[0_10px_30px_rgba(16,42,67,0.18)]"
            >
              <button
                type="button"
                aria-label="Close"
                onClick={() => setDesignationPopupMessage("")}
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md text-[16px] font-bold leading-none text-[#4b5563] hover:bg-[#f1f5f9] hover:text-[#102a43]"
              >
                ✕
              </button>
              {designationPopupMessage}
            </div>
          </div>,
          document.body,
        )}

      {/* LEFT SIDE: NOTES BAR + GRID + PAGINATION + HISTORY */}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {notesSlot &&
          createPortal(
            <div ref={notesWrapRef} className="relative">
              <button
                type="button"
                onClick={() => setNotesOpen((previous) => !previous)}
                className="inline-flex h-9 items-center whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-2.5 text-[12px] font-bold text-[#111827] hover:border-[#102a43]"
              >
                ✎ My notes
                {notesCount > 0 && (
                  <span className="ml-1.5 rounded-[9px] bg-[#102a43] px-1.5 text-[10.5px] font-extrabold text-white">
                    {notesCount}
                  </span>
                )}
              </button>

              {notesOpen && <NotesPopover contextLabel={notesContext} />}
            </div>,
            notesSlot,
          )}

        {/* Applied sorts: one removable tag each (click to remove), like the filter tags above the grid */}
        {sortList.length > 0 && !groupedRows && (
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#e5e7eb] bg-[#f8fafc] px-3 py-1.5">
            {sortList.map((item) => (
              <button
                key={item.key}
                type="button"
                title="Remove this sort"
                onClick={() =>
                  setSortList((previous) =>
                    previous.filter((x) => x.key !== item.key),
                  )
                }
                className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20"
              >
                Sort: {item.label || item.key} {item.dir === "desc" ? "↓" : "↑"}
                <X className="size-3" />
              </button>
            ))}
          </div>
        )}

        <div ref={gridViewportRef} className="min-h-0 flex-1 overflow-auto">
          <table
            className="border-separate border-spacing-0"
            style={{
              tableLayout: "fixed",
              width: "max-content",
              minWidth: "100%",
              fontFamily: TABLE_FONT,
            }}
          >
            <colgroup>
              <col style={{ width: SELECT_WIDTH }} />

              {orderedColumns.map((col) => (
                <col key={col.key} style={{ width: widthOf(col) }} />
              ))}
            </colgroup>

            <thead>
              <tr style={{ height: HEADER_HEIGHT }}>
                <th
                  className="sticky left-0 top-0 border-r border-b border-[#cbd5e1] p-0"
                  style={{
                    position: "sticky",
                    left: 0,
                    top: 0,
                    width: SELECT_WIDTH,
                    minWidth: SELECT_WIDTH,
                    maxWidth: SELECT_WIDTH,
                    height: HEADER_HEIGHT,
                    background: "#dfe8f3",
                    borderColor: "#c9d8ec",
                    zIndex: 80,
                  }}
                >
                  <div
                    className="flex items-center justify-center"
                    style={{ height: HEADER_HEIGHT }}
                  >
                    <Checkbox
                      checked={headerChecked}
                      onCheckedChange={() =>
                        toggleAll(
                          !allSelected,
                          displayRows.map((row) => row.id),
                        )
                      }
                      aria-label="Select all"
                      className="size-3.5"
                    />
                  </div>
                </th>

                {orderedColumns.map((col) => {
                  const isName = col.key === "name";
                  const isFrozen = isName;
                  const width = widthOf(col);
                  const showFilter = !NO_FILTER_COLUMNS.has(col.key);
                  const headerLabel = isName
                    ? "Employee"
                    : MERGED_LABELS[col.key] || col.label;
                  const headerWraps = wrapOf(col.key);
                  const headerEditable = !!col.editable && !col.computed;

                  return (
                    <th
                      key={col.key}
                      onContextMenu={
                        canReorderColumns && !isFrozen
                          ? (event) => {
                              event.preventDefault();
                              setOrderMenu({
                                key: col.key,
                                label: headerLabel,
                                x: event.clientX,
                                y: event.clientY,
                              });
                            }
                          : undefined
                      }
                      className="sticky border-r border-b border-[#c9d8ec] p-0"
                      style={{
                        position: "sticky",
                        top: 0,
                        ...(isFrozen ? { left: frozenLeftOf(col.key) } : {}),
                        width,
                        minWidth: width,
                        maxWidth: width,
                        height: HEADER_HEIGHT,
                        boxSizing: "border-box",
                        zIndex: isFrozen ? 90 : 60,
                        background: headerEditable ? "#b9e1cb" : "#dfe8f3",
                        fontFamily: TABLE_FONT,
                      }}
                    >
                      <div
                        className="flex h-auto w-full items-center gap-1 px-2"
                        style={{ minHeight: HEADER_HEIGHT }}
                      >
                        {headerEditable && (
                          <Pencil
                            aria-hidden="true"
                            className="size-3 shrink-0 text-[#15803d]"
                            strokeWidth={2.5}
                          />
                        )}
                        <span
                          className={cn(
                            "min-w-0 flex-1 overflow-hidden text-left text-[12px] font-semibold leading-[14px] text-[#102a43]",
                            headerWraps ? "break-words" : "truncate",
                          )}
                          title={headerLabel}
                        >
                          {headerLabel}
                        </span>

                        {isName && (
                          <span
                            className="group/info relative inline-flex shrink-0 items-center"
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Info
                              aria-label="About the Employee column"
                              tabIndex={0}
                              className="size-3.5 cursor-help text-[#1559a6] outline-none"
                              strokeWidth={2.25}
                            />
                            <span
                              role="tooltip"
                              className="pointer-events-none absolute left-[-8px] top-full z-[200] mt-1 hidden w-[190px] whitespace-normal rounded-[5px] bg-[#102a43] px-2 py-1.5 text-left text-[11px] font-normal leading-snug text-white shadow-lg group-hover/info:block group-focus-within/info:block"
                            >
                              Click the employee name to open the details panel.
                            </span>
                          </span>
                        )}

                        {showFilter && (
                          <div className="shrink-0">
                            <ColumnFilter
                              boxed
                              columnKey={col.key}
                              filter={filters[col.key]}
                              options={optionsFor(col.key)}
                              allValues={valuesFor ? valuesFor(col.key) : []}
                              onChange={(filter) => setFilter(col.key, filter)}
                              sortDirection={
                                sortList.find((item) => item.key === col.key)
                                  ?.dir || null
                              }
                              sortLevel={
                                sortList.findIndex(
                                  (item) => item.key === col.key,
                                ) + 1
                              }
                              onSortAsc={() =>
                                addSort(col.key, "asc", col.label)
                              }
                              onSortDesc={() =>
                                addSort(col.key, "desc", col.label)
                              }
                              isGrouped={groupBy.some(
                                (item) => item.key === col.key,
                              )}
                              onToggleGroup={() =>
                                toggleGroupColumn(col.key, col.label)
                              }
                              textFilters={!!col.editable}
                              closeOnHorizontalScroll
                            />
                          </div>
                        )}
                      </div>

                      <div
                        role="separator"
                        aria-label={`Resize ${headerLabel} column`}
                        title="Drag to resize column"
                        onPointerDown={(event) => startColumnResize(event, col)}
                        className="absolute top-0 right-[-5px] z-[100] h-full w-[11px] cursor-col-resize touch-none bg-[linear-gradient(90deg,transparent_5px,#7c93b2_5px,#7c93b2_6px,transparent_6px)] hover:bg-[linear-gradient(90deg,transparent_2px,#2f6fed_2px,#2f6fed_9px,transparent_9px)]"
                      />
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {groupedRows ? (
                groupedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={orderedColumns.length + 1}
                      className="px-3 py-8 text-center text-[12px] text-slate-500"
                    >
                      No employees match the current filters.
                    </td>
                  </tr>
                ) : (
                  renderGroupedSections(groupedRows)
                )
              ) : (
                <>
                  {pageRows.map((row, rowIndex) =>
                    renderDataRow(row, rowIndex),
                  )}

                  {pageRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={orderedColumns.length + 1}
                        className="px-3 py-8 text-center text-[12px] text-slate-500"
                      >
                        No employees match the current filters.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>

            {/* TOTAL ROW — sticky at the bottom (and left for the first columns) */}

            <tfoot>
              <tr style={{ height: FOOTER_HEIGHT }}>
                <td
                  className="border-r border-t border-[#c9d8ec]"
                  style={{
                    position: "sticky",
                    left: 0,
                    bottom: 0,
                    width: SELECT_WIDTH,
                    minWidth: SELECT_WIDTH,
                    maxWidth: SELECT_WIDTH,
                    height: FOOTER_HEIGHT,
                    background: "#dfe8f3",
                    zIndex: 70,
                  }}
                />

                {orderedColumns.map((col) => {
                  const isName = col.key === "name";
                  const width = widthOf(col);

                  let text = "";

                  if (isName) {
                    text = `Total · ${rows.length} row${rows.length === 1 ? "" : "s"}`;
                  } else if (col.key in totals.sums) {
                    text = formatHistoryNumber(totals.sums[col.key]);
                  } else if (col.key === "hikePct" && totals.hikePct !== null) {
                    text = `${totals.hikePct.toFixed(2)}%`;
                  }

                  return (
                    <td
                      key={col.key}
                      className={cn(
                        "overflow-hidden whitespace-nowrap border-r border-t border-[#c9d8ec] px-2 text-[12.25px] font-extrabold text-[#102a43]",
                        isName ? "text-left" : "text-right tabular-nums",
                      )}
                      style={{
                        position: "sticky",
                        bottom: 0,
                        ...(isName ? { left: frozenLeftOf(col.key) } : {}),
                        width,
                        minWidth: width,
                        maxWidth: width,
                        height: FOOTER_HEIGHT,
                        boxSizing: "border-box",
                        background: "#dfe8f3",
                        zIndex: isName ? 75 : 50,
                      }}
                      title={text}
                    >
                      {text}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>

        {orderMenu && canReorderColumns && (
          <ColumnOrderMenu
            target={orderMenu}
            columns={orderedColumns
              .filter(
                (column) =>
                  column.key !== orderMenu.key && !FROZEN_KEYS.has(column.key),
              )
              .map((column) => ({
                key: column.key,
                label: MERGED_LABELS[column.key] || column.label,
              }))}
            onClose={() => setOrderMenu(null)}
            onConfirm={(targetKey, side) =>
              saveSharedColumnOrder(
                moveColumn(columnOrder, orderMenu.key, targetKey, side),
              )
            }
          />
        )}

        {/* PAGINATION / GROUP STATUS BAR */}

        <div
          className="flex h-9 shrink-0 items-center justify-between border-t border-[#d5dce5] bg-[#f8fafc] px-3"
          style={{ fontFamily: APPRAISAL_FONT }}
        >
          <div className="text-[11px] text-slate-500">
            {groupedRows
              ? `Grouped by ${groupOnlyLabel}${sortOnlyLabel ? ` · Sorted by ${sortOnlyLabel}` : ""} — showing all ${rows.length} employees`
              : rows.length === 0
                ? "0 employees"
                : `Showing ${pageStart}-${pageEnd} of ${rows.length} employees${
                    sortList.length ? ` · Sorted by ${sortOnlyLabel}` : ""
                  }`}
          </div>

          {groupedRows ? (
            <button
              type="button"
              onClick={clearAllGroups}
              className="flex h-6 items-center justify-center rounded border border-[#cbd5e1] bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
            >
              Clear grouping
            </button>
          ) : (
            <div className="flex items-center gap-1">
              {sortList.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllSorts}
                  className="mr-2 flex h-6 items-center justify-center rounded border border-[#cbd5e1] bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                >
                  Clear sort
                </button>
              )}

              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                className="flex size-6 items-center justify-center rounded border border-[#cbd5e1] bg-white text-slate-500 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" />
              </button>

              {pageButtons.map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={cn(
                    "flex size-6 items-center justify-center rounded border text-[11px] font-medium",
                    page === currentPage
                      ? "border-[#173b63] bg-[#173b63] text-white"
                      : "border-[#cbd5e1] bg-white text-slate-500 hover:bg-slate-100",
                  )}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() =>
                  setCurrentPage((page) => Math.min(totalPages, page + 1))
                }
                className="flex size-6 items-center justify-center rounded border border-[#cbd5e1] bg-white text-slate-500 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* HISTORY DETAILS PANEL */}

        {showHistory && (
          <div
            id="history-panel"
            className="shrink-0 border-t border-[#173b63] bg-white"
            style={{
              fontFamily: APPRAISAL_FONT,
              // Kept short so more Appraisal Sheet rows stay visible; the
              // history table scrolls inside the panel.
              height: historyOnly ? "190px" : "min(260px, 30vh)",
              minHeight: historyOnly ? 0 : 190,
            }}
          >
            <div className="flex h-9 items-center justify-between bg-[#173b63] px-3 text-white">
              <div className="flex items-center gap-2">
                <History className="size-3.5" />

                <span className="text-[13px] font-bold">
                  History
                  {historyRow ? ` - ${historyRow.name}` : ""}
                </span>

                {historyRow && !historyLoading && (
                  <span className="text-[11px] opacity-75">
                    {cycleCountText(historyData)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="flex size-6 items-center justify-center rounded text-white hover:bg-white/10"
                aria-label="Close history"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <div className="h-[calc(100%-60px)] overflow-auto">
              {!historyRow ? (
                <div className="flex h-full items-center justify-center px-3 text-center text-[12px] text-slate-500">
                  Select an employee to view previous-year appraisal history.
                </div>
              ) : historyLoading ? (
                <div className="flex h-full items-center justify-center px-3 text-center text-[12px] text-slate-500">
                  Loading appraisal history...
                </div>
              ) : historyError ? (
                <div className="flex h-full flex-col items-center justify-center gap-1 px-3 text-center text-[12px] text-red-500">
                  <span>Unable to load appraisal history.</span>

                  <span className="text-[11px] text-slate-400">
                    {historyError}
                  </span>

                  <button
                    type="button"
                    onClick={retryHistory}
                    className="mt-1 flex h-6 items-center justify-center rounded border border-[#cbd5e1] bg-white px-2.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <table
                  ref={historyTableRef}
                  className="w-full border-collapse"
                  style={{ tableLayout: "fixed" }}
                >
                  <colgroup>
                    {historyWidths.map((w, i) => (
                      <col key={i} style={{ width: `${w}%` }} />
                    ))}
                  </colgroup>

                  <thead>
                    <tr className="bg-[#eef2f7]">
                      {[
                        {
                          key: "cycle",
                          label: "Appraisal Cycle Name",
                          formula: "",
                        },
                        {
                          key: "designation",
                          label: "Designation",
                          formula: "",
                        },
                        ...historyPanelColumns,
                      ].map((col, i, all) => (
                        <th
                          key={col.key}
                          className="sticky top-0 border-r border-b border-[#cbd5e1] bg-[#eef2f7] px-1.5 py-1.5 text-center align-top text-[11px] font-bold leading-tight text-[#24364d]"
                        >
                          <div className="break-words text-center">
                            {col.label}
                          </div>

                          {col.note && (
                            <div className="break-words text-center text-[10px] font-normal text-[#24364d]">
                              {col.note}
                            </div>
                          )}

                          <div className="min-h-[13px] text-center text-[10.5px] font-bold text-[#1d4ed8]">
                            {col.formula}
                          </div>

                          {i < all.length - 1 && (
                            <span
                              role="separator"
                              aria-orientation="vertical"
                              title="Drag to resize · double-click to reset"
                              onMouseDown={(event) =>
                                startHistoryResize(
                                  i,
                                  event,
                                  historyTableRef.current,
                                )
                              }
                              onDoubleClick={resetHistoryWidths}
                              className="absolute right-[-3px] top-0 z-10 h-full w-[6px] cursor-col-resize hover:bg-[#1d4ed8]/30"
                            />
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {historyData.map((item, index) => {
                      // The next normal cycle continues from the previous NORMAL cycle (skips exceptions).
                      const exc = isExceptionRecord(item);
                      // A normal cycle is compared with the previous NORMAL cycle (skips
                      // exceptions). An exception is compared with the cycle right before
                      // it, so it shows its own up / down change like every other row.
                      // Every row (exceptions included) is compared with the row right
                      // below it, so an exception cycle is not skipped.
                      const previous = historyData[index + 1];
                      const isLatest = index === 0;

                      return (
                        <tr
                          key={`${item.year}-${index}`}
                          className={cn(
                            "h-[46px]",
                            isLatest
                              ? "bg-[#fff9dc]"
                              : exc
                                ? "bg-[#fbfcfd] italic"
                                : "bg-white",
                          )}
                        >
                          <td
                            className={cn(
                              "border-r border-b border-[#e0e5ec] px-2 py-1 text-center text-[12px]",
                              exc
                                ? "font-semibold text-[#8a4b00]"
                                : "font-bold text-[#1859a8]",
                            )}
                          >
                            {item.cycleName || item.year}
                            {isLatest ? " ★" : ""}
                          </td>

                          <td
                            className={cn(
                              "break-words border-r border-b border-[#e0e5ec] px-1.5 py-1 text-center text-[11px] leading-tight",
                              exc ? "text-[#5f7482]" : "text-[#24364d]",
                            )}
                          >
                            {feedbackDesignation(
                              historyFeedback.items,
                              item.cycleName,
                              item.year,
                            ) ||
                              item.designation ||
                              "—"}
                          </td>

                          {historyPanelColumns.map((col) => {
                            const change = computeHistoryChange(
                              item[col.key],
                              previous ? previous[col.key] : undefined,
                              true,
                            );

                            const shouldFlash =
                              isLatest && historyFlashKeys.has(col.key);

                            return (
                              <td
                                key={col.key}
                                className={cn(
                                  "border-r border-b border-[#e0e5ec] px-1.5 py-1 text-right text-[12px] tabular-nums transition-colors duration-500",
                                  shouldFlash && "bg-[#ffd54f]",
                                  exc && "text-[#5f7482]",
                                )}
                              >
                                <div>{formatHistoryNumber(item[col.key])}</div>

                                <div
                                  className={cn(
                                    "text-[10px] not-italic",
                                    change.tone === "up" && "text-[#13804a]",
                                    change.tone === "down" && "text-[#a5432f]",
                                    change.tone === "neutral" &&
                                      "text-[#d97706]",
                                  )}
                                >
                                  {change.label}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT PANEL — opens when an employee name is clicked and follows the
          selected row. Tabs: Feedback, Request (Tech Ed only), + More. */}

      {detailOpen && liveHistoryRow && (
        <EmployeePanel
          employee={liveHistoryRow}
          team={rows}
          showRequest={showRequestTab}
          canDelegate={canDelegate}
          onRequest={onRequest}
          onClose={closeDetailPanel}
          view={viewForPanel}
          currentCycleName={currentCycleName}
          history={{
            loading: historyLoading,
            error: historyError,
            rows: historyData,
            onRetry: retryHistory,
          }}
        />
      )}

      {/* CHANGE TOAST */}

      {cellToast && toastParts?.error && (
        <div
          role="alert"
          className="pointer-events-none fixed z-[10000] max-w-[300px] rounded-md bg-[#b42318] px-3 py-2 text-[12px] font-semibold leading-snug text-white shadow-[0_6px_18px_rgba(20,30,50,.28)]"
          style={{
            left: cellToast.left,
            top: cellToast.top,
            fontFamily: APPRAISAL_FONT,
          }}
        >
          {toastParts.message}
        </div>
      )}

      {typingPopup && (
        <TypingHistoryPopup
          {...typingPopup}
          metricColumns={historyMetricColumns}
          anchorEl={typingAnchorRef.current}
          topOffset={
            gridViewportRef.current
              ? gridViewportRef.current.getBoundingClientRect().top
              : 112
          }
          onClose={() => setTypingClosed(true)}
        />
      )}

      {cellToast && toastParts && !toastParts.error && (
        <div
          className="pointer-events-none fixed z-[10000] max-w-[280px] rounded-md bg-[#17365d] px-3 py-2 text-[12px] leading-snug text-white shadow-[0_6px_18px_rgba(20,30,50,.28)]"
          style={{
            left: cellToast.left,
            top: cellToast.top,
            fontFamily: APPRAISAL_FONT,
          }}
        >
          <b className="text-[#ffd54f]">{cellToast.label}</b> is now{" "}
          {toastParts.valueText} —{" "}
          <span
            className={toastParts.down ? "text-[#ff9a8a]" : "text-[#8ee6ad]"}
          >
            {toastParts.text}
          </span>
        </div>
      )}

      {/* "last edited" notice */}

      {focusNotice && (
        <div
          className="pointer-events-none fixed bottom-4 left-1/2 z-[10000] -translate-x-1/2 rounded-md bg-[#17365d] px-3 py-2 text-[12px] text-white shadow-lg"
          style={{ fontFamily: APPRAISAL_FONT }}
        >
          {focusNotice}
        </div>
      )}
    </div>
  );
}