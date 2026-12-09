import { createContext, useContext, useMemo, useState } from "react";
import { Filter, Search, X } from "lucide-react";

const ExceptionalTableContext = createContext(null);

export function ExceptionalTableTools({ children, tableKey, style, className = "" }) {
  const [filters, setFilters] = useState({});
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
      <div key={tableKey} style={style} className={"min-w-0 " + className}>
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
