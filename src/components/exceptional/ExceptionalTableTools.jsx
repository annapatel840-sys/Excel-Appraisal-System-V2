// import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
// import { createPortal } from "react-dom";
// import { Filter, Search, X, ArrowDownAZ, ArrowUpAZ } from "lucide-react";

// const ExceptionalTableContext = createContext(null);

// export function ExceptionalTableTools({ children, tableKey, style, className = "" }) {
//   const [filters, setFilters] = useState({});
//   const [sort, setSort] = useState(null);
//   const rootRef = useRef(null);

//   useEffect(() => {
//     setFilters({});
//     setSort(null);
//   }, [tableKey]);

//   useEffect(() => {
//     const root = rootRef.current;
//     if (!root) return undefined;
//     const tables = [...root.querySelectorAll("table")];
//     const listeners = [];
//     tables.forEach((table) => {
//       const header = table.tHead?.rows?.[table.tHead.rows.length - 1];
//       if (!header) return;
//       table.style.tableLayout = "fixed";
//       const columns = [...header.cells].map((cell) => {
//         const col = document.createElement("col");
//         col.style.width = cell.getBoundingClientRect().width + "px";
//         return col;
//       });
//       const colgroup = document.createElement("colgroup");
//       columns.forEach((col) => colgroup.appendChild(col));
//       table.insertBefore(colgroup, table.firstChild);
//       listeners.push(() => colgroup.remove());
//       [...header.cells].forEach((cell, index) => {
//         cell.style.position = "sticky";
//         cell.style.boxSizing = "border-box";
//         cell.style.position = cell.classList.contains("sticky") ? "sticky" : "relative";
//         const handle = document.createElement("span");
//         handle.className = "absolute top-0 right-0 z-[95] block h-full w-[6px] cursor-col-resize touch-none select-none bg-transparent hover:bg-[#2f6fed]/40 active:bg-[#2f6fed]/60";
//         handle.title = "Drag horizontally to resize this column";
//         handle.setAttribute("role", "separator");
//         handle.setAttribute("aria-orientation", "vertical");
//         handle.setAttribute("aria-label", "Resize column " + (index + 1));
//         const down = (event) => {
//           event.preventDefault();
//           event.stopPropagation();
//           const startX = event.clientX;
//           const startWidth = cell.getBoundingClientRect().width;
//           const move = (moveEvent) => {
//             const delta = moveEvent.clientX - startX;
//             const width = Math.max(80, Math.min(560, startWidth + delta));
//             if (columns[index]) columns[index].style.width = width + "px";
//             const rows = [header, ...[...table.tBodies].flatMap((body) => [...body.rows])];
//             rows.forEach((row) => {
//               const target = row.cells[index];
//               if (!target || target.colSpan > 1) return;
//               target.style.width = width + "px";
//               target.style.minWidth = width + "px";
//               target.style.maxWidth = width + "px";
//               target.style.boxSizing = "border-box";
//             });
//           };
//           const up = () => {
//             window.removeEventListener("pointermove", move);
//             window.removeEventListener("pointerup", up);
//             window.removeEventListener("pointercancel", up);
//           };
//           window.addEventListener("pointermove", move);
//           window.addEventListener("pointerup", up, { once: true });
//           window.addEventListener("pointercancel", up, { once: true });
//           listeners.push(up);
//         };
//         handle.addEventListener("pointerdown", down);
//         cell.appendChild(handle);
//         listeners.push(() => handle.remove());
//       });
//     });
//     return () => listeners.forEach((cleanup) => cleanup());
//   }, [tableKey]);

//   const context = useMemo(() => ({
//     filters,
//     sort,
//     setFilter: (key, values) => setFilters((current) => {
//       const next = { ...current };
//       next[key] = values || [];
//       return next;
//     }),
//     setSort,
//     clearFilter: (key) => setFilters((current) => {
//       const next = { ...current };
//       delete next[key];
//       return next;
//     }),
//   }), [filters, sort]);

//   return (
//     <ExceptionalTableContext.Provider value={context}>
//       <div ref={rootRef} style={style} className={"min-w-0 " + className}>
//         {children}
//       </div>
//     </ExceptionalTableContext.Provider>
//   );
// }

// export function useExceptionalTableFilters(rows, getValue) {
//   const context = useContext(ExceptionalTableContext);
//   const filters = context?.filters || {};
//   const sort = context?.sort;
//   const normalize = (input) => String(input ?? "")
//     .toLocaleLowerCase()
//     .replace(/,/g, "")
//     .replace(/[^a-z0-9]+/g, " ")
//     .split(/\s+/)
//     .filter((token) => token && !["months", "month", "paid", "pending", "actual", "annual", "this", "request", "offer", "ctc", "effective", "next", "year", "due", "over", "budgeted"].includes(token));
//   const filtered = rows.filter((row) => Object.entries(filters).every(([key, selected]) => {
//     const valueTokens = normalize(getValue(row, key));
//     return selected.some((item) => {
//       const selectedTokens = normalize(item);
//       return selectedTokens.length > 0 && selectedTokens.every((token) => valueTokens.includes(token));
//     });
//   }));
//   if (!sort) return filtered;
//   return [...filtered].sort((a, b) => {
//     const left = String(getValue(a, sort.key) ?? "").toLocaleLowerCase();
//     const right = String(getValue(b, sort.key) ?? "").toLocaleLowerCase();
//     return left.localeCompare(right, undefined, { numeric: true }) * sort.direction;
//   });
// }

// export function ExceptionalFilterHeader({ filterKey, label, options = [] }) {
//   const context = useContext(ExceptionalTableContext);
//   const selected = context?.filters?.[filterKey] || [];
//   const hasFilter = Object.prototype.hasOwnProperty.call(context?.filters || {}, filterKey);
//   const [open, setOpen] = useState(false);
//   const [search, setSearch] = useState("");
//   const [draft, setDraft] = useState([]);
//   const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 410 });
//   const [domOptions, setDomOptions] = useState([]);
//   const buttonRef = useRef(null);
//   const menuRef = useRef(null);
//   const sourceOptions = options.length ? options : domOptions;
//   const uniqueOptions = [...new Set((sourceOptions || []).map((item) => String(item ?? "").trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, undefined, {numeric:true}));
//   const visibleOptions = uniqueOptions.filter((item) => item.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
//   const allSelected = uniqueOptions.length > 0 && draft.length === uniqueOptions.length;

//   useEffect(() => {
//     if (!open) return undefined;
//     const outside = (event) => {
//       if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return;
//       setOpen(false);
//       setSearch("");
//     };
//     const keydown = (event) => {
//       if (event.key === "Escape") {
//         setOpen(false);
//         setSearch("");
//       }
//     };
//     document.addEventListener("pointerdown", outside);
//     document.addEventListener("keydown", keydown);
//     return () => {
//       document.removeEventListener("pointerdown", outside);
//       document.removeEventListener("keydown", keydown);
//     };
//   }, [open]);

//   const toggleOpen = (event) => {
//     event.stopPropagation();
//     if (open) {
//       setOpen(false);
//       return;
//     }
//     const rect = buttonRef.current?.getBoundingClientRect();
//     const headerCell = buttonRef.current?.closest("th");
//     const table = buttonRef.current?.closest("table");
//     let popupOptions = uniqueOptions;
//     if (!options.length && headerCell && table) {
//       const columnIndex = headerCell.cellIndex;
//       const values = [...table.tBodies].flatMap((body) => [...body.rows]).map((row) => row.cells[columnIndex]?.innerText?.trim() || "").filter(Boolean);
//       popupOptions = [...new Set(values)].sort((a,b) => a.localeCompare(b, undefined, {numeric:true}));
//       setDomOptions(popupOptions);
//     }
//     if (rect) {
//       const width = Math.min(290, window.innerWidth - 16);
//       const spaceBelow = window.innerHeight - rect.bottom - 12;
//       const spaceAbove = rect.top - 12;
//       const openAbove = spaceBelow < 300 && spaceAbove > spaceBelow;
//       const available = Math.max(160, Math.min(410, openAbove ? spaceAbove : spaceBelow));
//       setPosition({
//         top: openAbove ? Math.max(8, rect.top - available - 4) : Math.min(window.innerHeight - 160, rect.bottom + 4),
//         left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
//         maxHeight: available,
//       });
//     }
//     setDraft(selected.length ? [...selected] : [...popupOptions].map((value) => value.toLocaleLowerCase()));
//     setSearch("");
//     setOpen(true);
//   };

//   const toggleValue = (value) => {
//     const normalized = value.toLocaleLowerCase();
//     setDraft((current) => current.includes(normalized) ? current.filter((item) => item !== normalized) : [...current, normalized]);
//   };

//   return (
//     <span className="relative ml-1 inline-flex shrink-0 align-middle">
//       <button ref={buttonRef} type="button" aria-label={"Filter " + label} aria-expanded={open} title={"Filter " + label}
//         onClick={toggleOpen}
//         className={"inline-flex size-6 items-center justify-center rounded border " + (hasFilter && selected.length !== uniqueOptions.length ? "border-[#2f6fed] bg-[#e7f0ff] text-[#1559a6]" : "border-[#c4d1df] bg-white text-[#43536b] hover:bg-[#eef4fb]")}>
//         <Filter size={13} strokeWidth={2.2} />
//       </button>
//       {open && createPortal(
//         <div ref={menuRef} style={{ position: "fixed", top: position.top, left: position.left, width: Math.min(290, window.innerWidth - 16), maxHeight: position.maxHeight, zIndex: 2147483000 }}
//           className="flex flex-col overflow-hidden rounded-md border border-[#cbd5e1] bg-white text-left text-xs shadow-2xl"
//           onClick={(event) => event.stopPropagation()}>
//           <button type="button" onClick={() => { context?.setSort({key: filterKey, direction: 1}); setOpen(false); }} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50"><ArrowDownAZ size={15}/> Sort A to Z</button>
//           <button type="button" onClick={() => { context?.setSort({key: filterKey, direction: -1}); setOpen(false); }} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50"><ArrowUpAZ size={15}/> Sort Z to A</button>
//           <button type="button" onClick={() => { context?.clearFilter(filterKey); setDraft([...uniqueOptions].map((value) => value.toLocaleLowerCase())); setOpen(false); }} disabled={!hasFilter} className="border-b border-slate-100 px-3 py-2 text-left text-slate-600 enabled:hover:bg-slate-50 disabled:opacity-40">Clear Filter From "{label}"</button>
//           <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-600">Select values</div>
//           <div className="relative border-b border-slate-200 p-2">
//             <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"/>
//             <input autoFocus type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" className="h-8 w-full rounded border border-[#cbd5e1] pl-7 pr-2 text-xs outline-none focus:border-[#2f6fed]"/>
//           </div>
//           <div className="max-h-[220px] overflow-y-auto p-2">
//             <label className="flex cursor-pointer items-center gap-2 border-b border-slate-100 pb-2 font-semibold">
//               <input type="checkbox" checked={allSelected} onChange={(event) => setDraft(event.target.checked ? [...uniqueOptions].map((value) => value.toLocaleLowerCase()) : [])}/>
//               (Select All)
//             </label>
//             {visibleOptions.map((value) => {
//               const normalized = value.toLocaleLowerCase();
//               return <label key={normalized} className="flex cursor-pointer items-center gap-2 py-1.5 hover:bg-slate-50">
//                 <input type="checkbox" checked={draft.includes(normalized)} onChange={() => toggleValue(value)}/>
//                 <span className="min-w-0 break-words">{value}</span>
//               </label>;
//             })}
//             {!visibleOptions.length && <p className="py-4 text-center text-slate-400">No matching values</p>}
//           </div>
//           <div className="flex justify-end gap-2 border-t border-slate-200 p-2">
//             <button type="button" onClick={() => { setOpen(false); setSearch(""); }} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50">Cancel</button>
//             <button type="button" onClick={() => { context?.setFilter(filterKey, draft); setOpen(false); setSearch(""); }} className="rounded bg-[#12304F] px-3 py-1.5 font-semibold text-white hover:bg-[#1d456d]">OK</button>
//           </div>
//         </div>,
//         document.body
//       )}
//     </span>
//   );
// }

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Filter, Search, X, ArrowDownAZ, ArrowUpAZ } from "lucide-react";

const ExceptionalTableContext = createContext(null);

export function ExceptionalTableTools({ children, tableKey, style, className = "" }) {
  const [filters, setFilters] = useState({});
  const [sort, setSort] = useState(null);
  const rootRef = useRef(null);
  // The grid registers its full (unfiltered, unpaged) rows here so the filter
  // pop-ups list every value, not only the rows on the current page.
  const sourceRef = useRef(null);

  useEffect(() => {
    setFilters({});
    setSort(null);
  }, [tableKey]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const tables = [...root.querySelectorAll("table")];
    const listeners = [];
    tables.forEach((table) => {
      const header = table.tHead?.rows?.[table.tHead.rows.length - 1];
      if (!header) return;
      table.style.tableLayout = "fixed";
      // A grid that already declares its own <colgroup> keeps those widths (no second, measured
      // colgroup that could disagree with it); otherwise one is built from the measured header.
      const ownCols = [...(table.querySelector(":scope > colgroup")?.children || [])];
      const reuse = ownCols.length === header.cells.length;
      const columns = reuse
        ? ownCols
        : [...header.cells].map((cell) => {
            const col = document.createElement("col");
            col.style.width = cell.getBoundingClientRect().width + "px";
            return col;
          });
      if (!reuse) {
        const colgroup = document.createElement("colgroup");
        columns.forEach((col) => colgroup.appendChild(col));
        table.insertBefore(colgroup, table.firstChild);
        listeners.push(() => colgroup.remove());
      }
      // Publishes each column's left / right sticky offset as CSS variables on the table, and keeps
      // the table exactly as wide as its columns, so sticky columns stay put after a resize.
      const syncLayout = () => {
        const widths = columns.map((col) => parseFloat(col.style.width) || 0);
        const total = widths.reduce((sum, width) => sum + width, 0);
        if (reuse && total) table.style.width = total + "px";
        let left = 0;
        widths.forEach((width, index) => {
          table.style.setProperty("--col-left-" + index, left + "px");
          table.style.setProperty("--col-right-" + index, total - left - width + "px");
          left += width;
        });
      };
      if (reuse) syncLayout();
      [...header.cells].forEach((cell, index) => {
        cell.style.position = "sticky";
        cell.style.boxSizing = "border-box";
        cell.style.position = cell.classList.contains("sticky") ? "sticky" : "relative";
        const handle = document.createElement("span");
        handle.className = "absolute top-0 right-[-5px] z-[100] block h-full w-[11px] cursor-col-resize touch-none select-none bg-[linear-gradient(90deg,transparent_5px,#7c93b2_5px,#7c93b2_6px,transparent_6px)] hover:bg-[linear-gradient(90deg,transparent_2px,#2f6fed_2px,#2f6fed_9px,transparent_9px)]";
        handle.title = "Drag horizontally to resize this column";
        handle.setAttribute("role", "separator");
        handle.setAttribute("aria-orientation", "vertical");
        handle.setAttribute("aria-label", "Resize column " + (index + 1));
        const down = (event) => {
          event.preventDefault();
          event.stopPropagation();
          const startX = event.clientX;
          const startWidth = cell.getBoundingClientRect().width;
          const move = (moveEvent) => {
            const delta = moveEvent.clientX - startX;
            const width = Math.max(80, Math.min(560, startWidth + delta));
            if (columns[index]) columns[index].style.width = width + "px";
            if (reuse) syncLayout();
            const rows = [header, ...[...table.tBodies].flatMap((body) => [...body.rows])];
            rows.forEach((row) => {
              const target = row.cells[index];
              if (!target || target.colSpan > 1) return;
              target.style.width = width + "px";
              target.style.minWidth = width + "px";
              target.style.maxWidth = width + "px";
              target.style.boxSizing = "border-box";
            });
          };
          const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
            window.removeEventListener("pointercancel", up);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up, { once: true });
          window.addEventListener("pointercancel", up, { once: true });
          listeners.push(up);
        };
        handle.addEventListener("pointerdown", down);
        cell.appendChild(handle);
        listeners.push(() => handle.remove());
      });
    });
    return () => listeners.forEach((cleanup) => cleanup());
  }, [tableKey]);

  const context = useMemo(() => ({
    filters,
    sort,
    sourceRef,
    setFilter: (key, values) => setFilters((current) => {
      const next = { ...current };
      next[key] = values || [];
      return next;
    }),
    setSort,
    clearFilter: (key) => setFilters((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    }),
  }), [filters, sort]);

  return (
    <ExceptionalTableContext.Provider value={context}>
      <div ref={rootRef} style={style} className={"isolate min-w-0 " + className}>
        {children}
      </div>
    </ExceptionalTableContext.Provider>
  );
}

// Changes whenever a filter or the sort changes (used to return to page 1).
export function useExceptionalTableSignature() {
  const context = useContext(ExceptionalTableContext);
  return JSON.stringify([context?.filters || {}, context?.sort || null]);
}

// `display(row, key)` may return friendlier text for the filter pop-up
// (for example "EMP001 - Name"); it falls back to the filter value.
export function useExceptionalTableFilters(rows, getValue, display) {
  const context = useContext(ExceptionalTableContext);
  const filters = context?.filters || {};
  const sort = context?.sort;
  if (context?.sourceRef) context.sourceRef.current = { rows, getValue, display };
  const normalize = (input) => String(input ?? "")
    .toLocaleLowerCase()
    .replace(/,/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((token) => token && !["months", "month", "paid", "pending", "actual", "annual", "this", "request", "offer", "ctc", "effective", "next", "year", "due", "over", "budgeted"].includes(token));
  const filtered = rows.filter((row) => Object.entries(filters).every(([key, selected]) => {
    const valueTokens = normalize(getValue(row, key));
    return selected.some((item) => {
      const selectedTokens = normalize(item);
      return selectedTokens.length > 0 && selectedTokens.every((token) => valueTokens.includes(token));
    });
  }));
  if (!sort) return filtered;
  return [...filtered].sort((a, b) => {
    const left = String(getValue(a, sort.key) ?? "").toLocaleLowerCase();
    const right = String(getValue(b, sort.key) ?? "").toLocaleLowerCase();
    return left.localeCompare(right, undefined, { numeric: true }) * sort.direction;
  });
}

export function ExceptionalFilterHeader({ filterKey, label, options = [] }) {
  const context = useContext(ExceptionalTableContext);
  const selected = context?.filters?.[filterKey] || [];
  const hasFilter = Object.prototype.hasOwnProperty.call(context?.filters || {}, filterKey);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState([]);
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 410 });
  const [domOptions, setDomOptions] = useState([]);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const sourceOptions = options.length ? options : domOptions;
  const uniqueOptions = [...new Set((sourceOptions || []).map((item) => String(item ?? "").trim()).filter(Boolean))].sort((a,b) => a.localeCompare(b, undefined, {numeric:true}));
  const visibleOptions = uniqueOptions.filter((item) => item.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  const allSelected = uniqueOptions.length > 0 && draft.length === uniqueOptions.length;

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => {
      if (menuRef.current?.contains(event.target) || buttonRef.current?.contains(event.target)) return;
      setOpen(false);
      setSearch("");
    };
    const keydown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keydown);
    };
  }, [open]);

  const toggleOpen = (event) => {
    event.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    const headerCell = buttonRef.current?.closest("th");
    const table = buttonRef.current?.closest("table");
    let popupOptions = uniqueOptions;
    const source = context?.sourceRef?.current;
    if (!options.length && source?.rows?.length) {
      popupOptions = [
        ...new Set(
          source.rows
            .map((row) => {
              const shown = source.display ? source.display(row, filterKey) : undefined;
              return String(shown ?? source.getValue(row, filterKey) ?? "").trim();
            })
            .filter(Boolean),
        ),
      ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      setDomOptions(popupOptions);
    } else if (!options.length && headerCell && table) {
      const columnIndex = headerCell.cellIndex;
      const values = [...table.tBodies].flatMap((body) => [...body.rows]).map((row) => row.cells[columnIndex]?.innerText?.trim() || "").filter(Boolean);
      popupOptions = [...new Set(values)].sort((a,b) => a.localeCompare(b, undefined, {numeric:true}));
      setDomOptions(popupOptions);
    }
    if (rect) {
      const width = Math.min(290, window.innerWidth - 16);
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      const openAbove = spaceBelow < 300 && spaceAbove > spaceBelow;
      const available = Math.max(160, Math.min(410, openAbove ? spaceAbove : spaceBelow));
      setPosition({
        top: openAbove ? Math.max(8, rect.top - available - 4) : Math.min(window.innerHeight - 160, rect.bottom + 4),
        left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
        maxHeight: available,
      });
    }
    setDraft(selected.length ? [...selected] : [...popupOptions].map((value) => value.toLocaleLowerCase()));
    setSearch("");
    setOpen(true);
  };

  const toggleValue = (value) => {
    const normalized = value.toLocaleLowerCase();
    setDraft((current) => current.includes(normalized) ? current.filter((item) => item !== normalized) : [...current, normalized]);
  };

  return (
    <span className="relative ml-1 inline-flex shrink-0 align-middle">
      <button ref={buttonRef} type="button" aria-label={"Filter " + label} aria-expanded={open} title={"Filter " + label}
        onClick={toggleOpen}
        className={"inline-flex size-6 items-center justify-center rounded border " + (hasFilter && selected.length !== uniqueOptions.length ? "border-[#2f6fed] bg-[#e7f0ff] text-[#1559a6]" : "border-[#c4d1df] bg-white text-[#43536b] hover:bg-[#eef4fb]")}>
        <Filter size={13} strokeWidth={2.2} />
      </button>
      {open && createPortal(
        <div ref={menuRef} style={{ position: "fixed", top: position.top, left: position.left, width: Math.min(290, window.innerWidth - 16), maxHeight: position.maxHeight, zIndex: 2147483000 }}
          className="flex flex-col overflow-hidden rounded-md border border-[#cbd5e1] bg-white text-left text-xs shadow-2xl"
          onClick={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => { context?.setSort({key: filterKey, direction: 1}); setOpen(false); }} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50"><ArrowDownAZ size={15}/> Sort A to Z</button>
          <button type="button" onClick={() => { context?.setSort({key: filterKey, direction: -1}); setOpen(false); }} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-left hover:bg-slate-50"><ArrowUpAZ size={15}/> Sort Z to A</button>
          <button type="button" onClick={() => { context?.clearFilter(filterKey); setDraft([...uniqueOptions].map((value) => value.toLocaleLowerCase())); setOpen(false); }} disabled={!hasFilter} className="border-b border-slate-100 px-3 py-2 text-left text-slate-600 enabled:hover:bg-slate-50 disabled:opacity-40">Clear Filter From "{label}"</button>
          <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-600">Select values</div>
          <div className="relative border-b border-slate-200 p-2">
            <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input autoFocus type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" className="h-8 w-full rounded border border-[#cbd5e1] pl-7 pr-2 text-xs outline-none focus:border-[#2f6fed]"/>
          </div>
          <div className="max-h-[220px] overflow-y-auto p-2">
            <label className="flex cursor-pointer items-center gap-2 border-b border-slate-100 pb-2 font-semibold">
              <input type="checkbox" checked={allSelected} onChange={(event) => setDraft(event.target.checked ? [...uniqueOptions].map((value) => value.toLocaleLowerCase()) : [])}/>
              (Select All)
            </label>
            {visibleOptions.map((value) => {
              const normalized = value.toLocaleLowerCase();
              return <label key={normalized} className="flex cursor-pointer items-center gap-2 py-1.5 hover:bg-slate-50">
                <input type="checkbox" checked={draft.includes(normalized)} onChange={() => toggleValue(value)}/>
                <span className="min-w-0 break-words">{value}</span>
              </label>;
            })}
            {!visibleOptions.length && <p className="py-4 text-center text-slate-400">No matching values</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 p-2">
            <button type="button" onClick={() => { setOpen(false); setSearch(""); }} className="rounded border border-slate-300 px-3 py-1.5 hover:bg-slate-50">Cancel</button>
            <button type="button" onClick={() => { context?.setFilter(filterKey, draft); setOpen(false); setSearch(""); }} className="rounded bg-[#12304F] px-3 py-1.5 font-semibold text-white hover:bg-[#1d456d]">OK</button>
          </div>
        </div>,
        document.body
      )}
    </span>
  );
}