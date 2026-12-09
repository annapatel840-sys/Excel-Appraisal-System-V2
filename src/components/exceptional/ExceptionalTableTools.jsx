import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Filter, Search, X } from "lucide-react";

const ExceptionalTableContext = createContext(null);

export function ExceptionalTableTools({ children, tableKey, style, className = "" }) {
  const [filters, setFilters] = useState({});
  const rootRef = useRef(null);
  useEffect(() => setFilters({}), [tableKey]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const tables = [...root.querySelectorAll("table")];
    const listeners = [];
    tables.forEach((table) => {
      const header = table.tHead?.rows?.[table.tHead.rows.length - 1];
      if (!header) return;
      const bodyRows = [...table.tBodies].flatMap((body) => [...body.rows]);
      [...header.cells].forEach((cell, index) => {
        cell.style.position = "sticky";
        const handle = document.createElement("span");
        handle.className = "absolute top-0 right-[-4px] z-[90] h-full w-[9px] cursor-col-resize touch-none bg-[linear-gradient(90deg,transparent_4px,#8ca3bf_4px,#8ca3bf_5px,transparent_5px)] hover:bg-[linear-gradient(90deg,transparent_2px,#2f6fed_2px,#2f6fed_7px,transparent_7px)]";
        handle.title = "Drag to resize column";
        handle.setAttribute("role", "separator");
        handle.setAttribute("aria-label", "Resize column " + (index + 1));
        const down = (event) => {
          event.preventDefault();
          event.stopPropagation();
          const startX = event.clientX;
          const startWidth = cell.getBoundingClientRect().width;
          const move = (moveEvent) => {
            const width = Math.max(72, Math.min(520, startWidth + moveEvent.clientX - startX));
            [header, ...bodyRows].forEach((row) => {
              const target = row.cells[index];
              if (target) {
                target.style.width = width + "px";
                target.style.minWidth = width + "px";
                target.style.maxWidth = width + "px";
              }
            });
          };
          const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up, { once: true });
          listeners.push(() => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); });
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
    setFilter: (key, value) => setFilters((current) => {
      const next = { ...current };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    }),
  }), [filters]);

  return (
    <ExceptionalTableContext.Provider value={context}>
      <div ref={rootRef} style={style} className={"min-w-0 " + className}>
        {children}
      </div>
    </ExceptionalTableContext.Provider>
  );
}

export function useExceptionalTableFilters(rows, getValue) {
  const context = useContext(ExceptionalTableContext);
  const filters = context?.filters || {};
  return rows.filter((row) => Object.entries(filters).every(([key, query]) =>
    String(getValue(row, key) ?? "").toLowerCase().includes(query.toLowerCase())
  ));
}

export function ExceptionalFilterHeader({ filterKey, label }) {
  const context = useContext(ExceptionalTableContext);
  const value = context?.filters?.[filterKey] || "";
  const [open, setOpen] = useState(false);
  return (
    <span className="relative ml-1 inline-flex shrink-0 align-middle">
      <button type="button" aria-label={"Filter " + label} aria-expanded={open} title={"Filter " + label}
        onClick={(event) => { event.stopPropagation(); setOpen((current) => !current); }}
        className={"inline-flex size-6 items-center justify-center rounded border " + (value ? "border-[#2f6fed] bg-[#e7f0ff] text-[#1559a6]" : "border-[#c4d1df] bg-white text-[#43536b] hover:bg-[#eef4fb]")}>
        <Filter size={13} strokeWidth={2.2} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[120] mt-1 w-52 rounded-md border border-[#cbd5e1] bg-white p-2 text-left shadow-xl" onClick={(event) => event.stopPropagation()}>
          <label className="mb-1 block text-[10px] font-semibold text-slate-600">{label}</label>
          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
            <input autoFocus type="search" value={value} onChange={(event) => context?.setFilter(filterKey, event.target.value)} placeholder="Type to filter…" className="h-8 w-full rounded border border-[#cbd5e1] pl-7 pr-2 text-[11px] font-normal text-slate-800 outline-none focus:border-[#2f6fed]" />
          </div>
          <div className="mt-2 flex items-center justify-between">
            <button type="button" onClick={() => context?.setFilter(filterKey, "")} className="text-[10px] font-semibold text-[#1559a6]">Clear</button>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex items-center gap-1 rounded bg-[#12304F] px-2 py-1 text-[10px] font-semibold text-white">Done <X size={11}/></button>
          </div>
        </div>
      )}
    </span>
  );
}
