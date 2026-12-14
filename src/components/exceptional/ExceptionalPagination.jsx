import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useExceptionalTableSignature } from "./ExceptionalTableTools";

export const PAGE_SIZE = 20;

// Slices an already filtered / sorted list into pages. The page goes back to 1
// whenever the number of rows, the filters or the sort change.
// `anchorIndex` (index of a row in `rows`, -1 for none): the first time it is known, open the
// page that row is on (used to come back to the employee that was open on the Detailed Screen).
export function usePagination(rows, initialSize = PAGE_SIZE, { anchorIndex = -1 } = {}) {
  const signature = useExceptionalTableSignature();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialSize);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const anchoredRef = useRef(false);

  // Back to page 1 only when something actually changed (not on the first render, so a page
  // opened through `anchorIndex` is not undone, also under React StrictMode's double effect run).
  const lastRef = useRef({ total, signature, pageSize });
  useEffect(() => {
    const last = lastRef.current;
    if (last.total === total && last.signature === signature && last.pageSize === pageSize) return;
    lastRef.current = { total, signature, pageSize };
    setPage(1);
  }, [total, signature, pageSize]);

  // Declared after the reset above so its page wins when both run in the same render.
  useEffect(() => {
    if (anchoredRef.current || anchorIndex < 0) return;
    anchoredRef.current = true;
    setPage(Math.floor(anchorIndex / pageSize) + 1);
  }, [anchorIndex, pageSize]);

  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => rows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [rows, safePage, pageSize],
  );
  const start = total ? (safePage - 1) * pageSize + 1 : 0;
  const end = Math.min(safePage * pageSize, total);

  return {
    pageRows,
    page: safePage,
    pageSize,
    total,
    totalPages,
    start,
    end,
    setPage,
    setPageSize,
  };
}

// Up to 7 numbered buttons, sliding with the current page (same as the annual Appraisal Sheet).
function pageButtons(page, totalPages) {
  return Array.from({ length: Math.min(totalPages, 7) }, (_, index) => {
    if (totalPages <= 7) return index + 1;
    if (page <= 4) return index + 1;
    if (page >= totalPages - 3) return totalPages - 6 + index;
    return page - 3 + index;
  });
}

const ARROW =
  "flex size-6 items-center justify-center rounded border border-[#cbd5e1] bg-white text-slate-500 hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40";

// Footer identical to the annual Appraisal Sheet bar: "Showing x-y of n employees" on the left,
// previous / numbered pages / next on the right. The page size is fixed (no "Rows" selector).
export function ExceptionalPager({ pager, label = "employees", children }) {
  const { page, totalPages, setPage, start, end, total } = pager;
  return (
    <div className="flex h-9 shrink-0 items-center justify-between border-t border-[#d5dce5] bg-[#f8fafc] px-3">
      <div className="text-[11px] text-slate-500">
        {total === 0 ? `0 ${label}` : `Showing ${start}-${end} of ${total} ${label}`}
        {children ? <> · {children}</> : null}
      </div>
      <div className="flex items-center gap-1" role="navigation" aria-label="Pagination">
        <button type="button" className={ARROW} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="size-3.5" />
        </button>
        {pageButtons(page, totalPages).map((item) => (
          <button
            key={item}
            type="button"
            aria-current={item === page ? "page" : undefined}
            onClick={() => setPage(item)}
            className={
              "flex size-6 items-center justify-center rounded border text-[11px] font-medium " +
              (item === page
                ? "border-[#173b63] bg-[#173b63] text-white"
                : "border-[#cbd5e1] bg-white text-slate-500 hover:bg-slate-100")
            }
          >
            {item}
          </button>
        ))}
        <button type="button" className={ARROW} disabled={page >= totalPages} onClick={() => setPage(page + 1)} aria-label="Next page">
          <ChevronRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}