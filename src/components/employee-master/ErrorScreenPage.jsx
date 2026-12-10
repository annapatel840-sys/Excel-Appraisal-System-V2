import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";

import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import {
  FilterStatus,
  FilterTh,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "./FilterableTable";

/* ============================================================
   HR Operations > Error Screen
   Lists the errors the app has recorded (Data Store table Error_Screen,
   read through payrollcycleapi resource=errors). Newest first; the most
   recent error is highlighted with a "Latest" tag. The header filters,
   sorting and column resizing work like every other master screen.
   ============================================================ */

const COLUMNS = [
  { key: "time", label: "Date & Time", kind: "text", get: (r) => r.time },
  { key: "screen", label: "Screen", kind: "text", get: (r) => r.screen },
  { key: "how", label: "How It Occurred", kind: "text", get: (r) => r.how },
  { key: "error", label: "Error", kind: "text", get: (r) => r.error },
  { key: "login", label: "Login Email", kind: "text", get: (r) => r.login },
  { key: "location", label: "Location", kind: "text", get: (r) => r.location },
  { key: "viewAs", label: "View As", kind: "text", get: (r) => r.viewAs },
  { key: "cycle", label: "Cycle", kind: "text", get: (r) => r.cycle },
  { key: "source", label: "Source", kind: "text", get: (r) => r.source },
];
const COL_KEYS = COLUMNS.map((c) => c.key);
const COL_W = { time: 150, screen: 170, how: 250, error: 320, login: 220, location: 100, viewAs: 110, cycle: 170, source: 200 };

export function ErrorScreenPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState("");
  const [selected, setSelected] = useState("");
  const rz = useColumnResize(COL_W);
  const tf = useTableFilters(rows, COLUMNS);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed("");
    try {
      const data = await payrollCycleRequest("errors", { fresh: true });
      setRows(Array.isArray(data?.errors) ? data.errors : []);
    } catch (error) {
      setFailed(error?.message || "The errors could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The newest error of the whole list (not of the filtered view).
  const latest = useMemo(() => rows.reduce((a, r) => (r.time > a ? r.time : a), ""), [rows]);

  return (
    <div className="esp">
      <style>{CSS}</style>
      <div className="esp-pane">
        <div className="esp-top">
          <h1>Error Screen</h1>
          <span className="esp-cnt">
            {loading ? "Loading errors…" : `Showing ${tf.rows.length} of ${rows.length} errors`}
          </span>
          <span className="esp-sp" />
          <button type="button" className="esp-btn" onClick={load} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        <FilterStatus tf={tf} noun="errors" />

        {failed && <div className="esp-fail">{failed}</div>}

        <div className="esp-tw">
          <table className="esp-table" style={resizableTableStyle(rz, COL_KEYS)}>
            <ResizableCols rz={rz} keys={COL_KEYS} />
            <thead>
              <tr>
                {COLUMNS.map((col) => (
                  <FilterTh key={col.key} tf={tf} col={col} rz={rz} closeOnScroll />
                ))}
              </tr>
            </thead>
            <tbody>
              {tf.rows.length ? (
                tf.rows.map((r) => (
                  <tr
                    key={r.id || `${r.time}|${r.error}`}
                    className={`${r.time === latest ? "latest" : ""}${selected === r.id ? " sel" : ""}`}
                    onClick={() => setSelected(r.id)}
                  >
                    {COLUMNS.map((col) => (
                      <td key={col.key} className={col.key === "error" ? "err" : undefined}>
                        {col.get(r)}
                        {col.key === "time" && r.time === latest && <span className="new">Latest</span>}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr className="ft-empty">
                  <td colSpan={COLUMNS.length}>
                    {loading
                      ? "Loading errors…"
                      : rows.length
                        ? "No errors match these filters. Use Clear all to see every error."
                        : "No errors have been recorded."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default ErrorScreenPage;

const CSS = `
.esp { font-family: Inter, "Segoe UI", Arial, sans-serif; font-size: 12.5px; color: #111827; }
.esp-pane { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px 16px; }
.esp-top { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
.esp-top h1 { margin: 0; font-size: 20px; font-weight: 700; color: #102a43; }
.esp-cnt { color: #6b7280; font-size: 12px; }
.esp-sp { flex: 1; }
.esp-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #d1d5db; background: #fff; border-radius: 6px; padding: 6px 12px; font: inherit; font-weight: 700; font-size: 12px; color: #102a43; cursor: pointer; }
.esp-btn:disabled { opacity: .6; cursor: default; }
.esp-fail { margin: 0 0 10px; padding: 8px 12px; border: 1px solid #f3c1bc; border-radius: 8px; background: #fef3f2; color: #b42318; font-weight: 600; }
.esp-tw { border: 1px solid #d4dbe5; border-radius: 8px; overflow: auto; max-height: calc(100vh - 230px); }
.esp-table { border-collapse: separate; border-spacing: 0; font-size: 12.5px; }
.esp-table th { position: sticky; top: 0; z-index: 2; background: #e6eef8; color: #102a43; font-size: 11px; font-weight: 700; text-align: left; padding: 6px 6px 6px 8px; border-bottom: 1px solid #cbd5e1; border-right: 1px solid #c9d8ec; }
.esp-table td { padding: 8px; border-bottom: 1px solid #e0e5ec; border-right: 1px solid #e0e5ec; background: #fbfcfe; color: #374151; vertical-align: top; cursor: default; }
.esp-table tbody tr:nth-child(even) td { background: #f2f5f9; }
.esp-table tbody tr:hover td { background: #eaf2ff; }
.esp-table tbody tr.latest td { background: #dcebff; }
.esp-table tbody tr.sel td { box-shadow: inset 0 2px 0 #2f6fed, inset 0 -2px 0 #2f6fed; }
.esp-table td.err { color: #b42318; font-weight: 600; }
.esp .new { display: inline-block; margin-left: 6px; border-radius: 9px; background: #fff; color: #1d4fa8; box-shadow: inset 0 0 0 1px #2f6fed; padding: 0 7px; font-size: 10.5px; font-weight: 800; }
${filterTableCss(".esp", ".esp-table")}
`;