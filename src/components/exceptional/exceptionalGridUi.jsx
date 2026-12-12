import { ColumnFilter } from "@/components/appraisal/ColumnFilter";
import { ExceptionalFilterHeader } from "./ExceptionalTableTools";

// Shared look for the Exceptional grids (Consolidated, Bonus payout, ...), matching the
// Appraisal Sheet tab: boxed header cells, a frozen Employee column and a header that always
// paints above the frozen body cells.
export const EMP_COL_WIDTH = 250;
export const NUM_COL_WIDTH = 116;
export const GROUP_ROW_HEIGHT = 34;
export const FROZEN_SHADOW = "6px 0 8px -6px rgba(16,42,67,.25)";

// The <thead> is itself a stacking context, so it must out-rank every frozen body cell (z-30)
// or the Employee column climbs over the column labels while scrolling.
export const THEAD_CLASS = "sticky top-0 z-[100]";

export const HEAD = "border-b border-r border-[#c9d8ec] bg-[#dfe8f3] p-0 text-left align-middle text-[12px] font-semibold text-[#102a43]";
export const GROUP = "border-b-[3px] border-r border-r-[#c9d8ec] bg-[#dfe8f3] px-2 py-0 text-left align-middle text-[11px] font-extrabold uppercase tracking-[0.05em] text-[#102a43]";
export const CELL = "border-b border-r border-[#dde3ec] px-2 py-1.5 align-middle text-[12.25px] font-medium tabular-nums text-[#111827]";
export const FOOT = "border-r border-t border-[#c9d8ec] bg-[#dfe8f3] px-2 py-2 align-middle text-[12.25px] font-extrabold tabular-nums text-[#102a43]";
export const rowBg = (index) => (index % 2 ? "#E8EDF4" : "#ffffff");

// Header cell content: label + small sub-label on the left, the boxed filter funnel on the right.
export function HeadContent({ label, sub, filterKey, filterLabel, filter, align = "left", minHeight = 56 }) {
  return (
    <div className="flex w-full items-center gap-1 px-2" style={{ minHeight }}>
      <span className={"min-w-0 flex-1 break-words text-[12px] font-semibold leading-[14px] text-[#102a43] " + (align === "right" ? "text-right" : "text-left")} title={label}>
        {label}
        {sub ? <span className="block text-[10px] font-normal leading-[12px] text-[#556880]">{sub}</span> : null}
      </span>
      {filter || (filterKey ? <ExceptionalFilterHeader filterKey={filterKey} label={filterLabel || label} /> : null)}
    </div>
  );
}

export function GridColgroup({ widths }) {
  return (
    <colgroup>
      {widths.map((width, index) => <col key={index} style={{ width }} />)}
    </colgroup>
  );
}

// The Appraisal Sheet's header filter (boxed funnel + Excel-style menu), driven by `useTableFilters`.
// `col` is { key, label, kind: "text" | "number", get }.
export function GridColumnFilter({ tf, col }) {
  const sortIndex = tf.sorts.findIndex((item) => item.key === col.key);
  return (
    <div className="shrink-0">
      <ColumnFilter
        boxed
        alwaysBelow
        allowGroup={false}
        closeOnHorizontalScroll
        columnKey={col.key}
        label={col.label}
        kind={col.kind}
        filter={tf.filters[col.key]}
        options={tf.optionsFor(col)}
        allValues={col.kind === "number" ? tf.valuesFor(col) : []}
        onChange={(filter) => tf.setFilter(col.key, filter)}
        sortDirection={sortIndex >= 0 ? tf.sorts[sortIndex].dir : null}
        sortLevel={sortIndex + 1}
        onSortAsc={() => tf.addSort(col.key, "asc")}
        onSortDesc={() => tf.addSort(col.key, "desc")}
      />
    </div>
  );
}