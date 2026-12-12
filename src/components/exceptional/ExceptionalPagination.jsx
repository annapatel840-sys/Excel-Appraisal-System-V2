import { useEffect, useMemo, useRef, useState } from "react";

import { useExceptionalTableSignature } from "./ExceptionalTableTools";

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

// Slices an already filtered / sorted list into pages. The page goes back to 1
// whenever the number of rows, the filters or the sort change.
// `anchorIndex` (index of a row in `rows`, -1 for none): the first time it is known, open the
// page that row is on (used to come back to the employee that was open on the Detailed Screen).
export function usePagination(rows, initialSize = 25, { anchorIndex = -1 } = {}) {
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

// 1 … 4 5 [6] 7 8 … 20
function pageWindow(page, totalPages) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => items.add(n));
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((n) => items.add(n));
  const sorted = [...items].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, index) => {
    if (index && n - sorted[index - 1] > 1) out.push("gap-" + n);
    out.push(n);
  });
  return out;
}

const BTN =
  "flex h-6 min-w-[26px] items-center justify-center rounded-md border border-[#d1d5db] bg-white px-1.5 text-xs font-semibold text-[#374151] hover:bg-[#eef4fb] disabled:cursor-not-allowed disabled:opacity-40";

// Footer matching the reference ".pg" bar: "Showing x–y of n" on the left,
// page buttons on the right.
export function ExceptionalPager({ pager, label = "employees", children, sizes = PAGE_SIZE_OPTIONS }) {
  const { page, totalPages, setPage, pageSize, setPageSize, start, end, total } = pager;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#e5e7eb] px-3 py-1.5 text-xs text-[#4b5563]">
      <span>
        Showing {start}–{end} of {total} {label}
        {children ? <> · {children}</> : null}
      </span>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1">
          Rows
          <select
            value={pageSize}
            onChange={(event) => setPageSize(Number(event.target.value))}
            className="h-6 rounded-md border border-[#d1d5db] bg-white px-1 text-xs"
            aria-label="Rows per page"
          >
            {sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1" role="navigation" aria-label="Pagination">
          <button type="button" className={BTN} disabled={page <= 1} onClick={() => setPage(1)} aria-label="First page" title="First page">
            «
          </button>
          <button type="button" className={BTN} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page" title="Previous page">
            ‹
          </button>
          {pageWindow(page, totalPages).map((item) =>
            typeof item === "string" ? (
              <span key={item} className="px-1 text-[#6b7280]">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                aria-current={item === page ? "page" : undefined}
                onClick={() => setPage(item)}
                className={
                  BTN +
                  (item === page ? " !border-[#2f6fed] !bg-[#2f6fed] !text-white hover:!bg-[#2f6fed]" : "")
                }
              >
                {item}
              </button>
            ),
          )}
          <button type="button" className={BTN} disabled={page >= totalPages} onClick={() => setPage(page + 1)} aria-label="Next page" title="Next page">
            ›
          </button>
          <button type="button" className={BTN} disabled={page >= totalPages} onClick={() => setPage(totalPages)} aria-label="Last page" title="Last page">
            »
          </button>
        </div>
      </div>
    </div>
  );
}