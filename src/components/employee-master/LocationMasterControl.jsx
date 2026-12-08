// import { useCallback, useEffect, useRef, useState } from "react";
// import { Check, ChevronDown, Plus, Settings2, X } from "lucide-react";
// import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
// import "./employee-master-ui.css";

// const blank = {
//   location_name: "",
//   location_code: "",
//   address: "",
//   currency_code: "",
// };
// const normalize = (x) => ({
//   ...x,
//   id: String(x.id || ""),
//   status:
//     String(x.status || "Active").toLowerCase() === "inactive"
//       ? "Inactive"
//       : "Active",
// });

// export function LocationMasterControl({
//   value = "All",
//   onChange,
//   ariaLabel = "Filter by location",
//   valueKey = "location_name",
//   showCurrencyCode = false,
//   triggerClassName = "",
//   managerOnly = false,
//   // View-only (Access level "View"): no add / edit / activate controls.
//   readOnly = false,
// }) {
//   const [locations, setLocations] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [menu, setMenu] = useState(false);
//   const dropdownRef = useRef(null);
//   const [modal, setModal] = useState(false);
//   const [creating, setCreating] = useState(false);
//   const [form, setForm] = useState(blank);
//   const [editing, setEditing] = useState("");
//   const [draft, setDraft] = useState(null);
//   const [saving, setSaving] = useState("");
//   const [error, setError] = useState("");

//   const load = useCallback(async () => {
//     setLoading(true);
//     try {
//       const data = await payrollCycleRequest("locations");
//       setLocations((Array.isArray(data) ? data : []).map(normalize));
//       setError("");
//     } catch (e) {
//       setError(e?.message || "Unable to load Location Master.");
//     } finally {
//       setLoading(false);
//     }
//   }, []);
//   useEffect(() => {
//     load();
//   }, [load]);

//   useEffect(() => {
//     if (!menu) return undefined;

//     const closeOnOutsidePointer = (event) => {
//       if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
//         setMenu(false);
//       }
//     };
//     const closeOnEscape = (event) => {
//       if (event.key === "Escape") setMenu(false);
//     };

//     document.addEventListener("pointerdown", closeOnOutsidePointer);
//     document.addEventListener("keydown", closeOnEscape);
//     return () => {
//       document.removeEventListener("pointerdown", closeOnOutsidePointer);
//       document.removeEventListener("keydown", closeOnEscape);
//     };
//   }, [menu]);

//   const save = async (loc) => {
//     const payload = {
//       id: loc.id || undefined,
//       location_name: String(loc.location_name || "").trim(),
//       location_code: String(loc.location_code || "")
//         .trim()
//         .toUpperCase(),
//       address: String(loc.address || "").trim(),
//       currency_code: String(loc.currency_code || "")
//         .trim()
//         .toUpperCase(),
//       status: loc.status === "Inactive" ? "Inactive" : "Active",
//     };
//     if (!payload.location_name || !payload.location_code) {
//       setError("Location Name and Location Code are required.");
//       return;
//     }
//     setSaving(loc.id || "new");
//     setError("");
//     try {
//       const result = await payrollCycleRequest("locations", {
//         method: "POST",
//         body: payload,
//       });
//       await load();
//       if (!loc.id) {
//         onChange?.(
//           valueKey === "location_code"
//             ? result?.location_code || payload.location_code
//             : result?.location_name || payload.location_name,
//         );
//       }
//       setEditing("");
//       setDraft(null);
//       setCreating(false);
//       setForm(blank);
//     } catch (e) {
//       setError(e?.message || "Unable to save location.");
//     } finally {
//       setSaving("");
//     }
//   };
//   const close = () => {
//     if (saving) return;
//     setModal(false);
//     setCreating(false);
//     setEditing("");
//     setDraft(null);
//     setForm(blank);
//     setError("");
//   };

//   useEffect(() => {
//     if (!modal) return undefined;
//     const closeModalOnEscape = (event) => {
//       if (event.key === "Escape") close();
//     };
//     document.addEventListener("keydown", closeModalOnEscape);
//     return () => document.removeEventListener("keydown", closeModalOnEscape);
//   }, [modal, saving]);

//   const active = locations.filter((x) => x.status === "Active");

//   return (
//     <>
//       {managerOnly && (
//         <section className="em-location-master-page">
//           <div className="em-location-master-page-head">
//             <div>
//               <h2>Location Master</h2>
//               <p>Manage locations shared across Employee Master, Eligibility List, and Appraisal Cycle Master.</p>
//             </div>
//             {!readOnly && (
//             <button
//               type="button"
//               className="em-btn em-btn-primary"
//               onClick={() => {
//                 setCreating((v) => !v);
//                 setForm(blank);
//                 setError("");
//                 setEditing("");
//                 setDraft(null);
//               }}
//             >
//               {creating ? "Cancel Add" : "Add Location"} <Plus size={14} />
//             </button>
//             )}
//           </div>

//           {error && <div className="em-location-error" role="alert">{error}</div>}

//           {creating && !readOnly && (
//             <form
//               className="em-location-form em-location-inline-form"
//               onSubmit={(e) => {
//                 e.preventDefault();
//                 save({ ...form, status: "Active" });
//               }}
//             >
//               <label>
//                 Location Name *
//                 <input required maxLength={120} value={form.location_name}
//                   onChange={(e) => setForm((v) => ({ ...v, location_name: e.target.value }))} />
//               </label>
//               <label>
//                 Location Code *
//                 <input required maxLength={30} value={form.location_code}
//                   onChange={(e) => setForm((v) => ({ ...v, location_code: e.target.value.toUpperCase() }))} />
//               </label>
//               <label>
//                 Address
//                 <input maxLength={250} value={form.address}
//                   onChange={(e) => setForm((v) => ({ ...v, address: e.target.value }))} />
//               </label>
//               <label>
//                 Currency Code
//                 <input maxLength={10} value={form.currency_code}
//                   onChange={(e) => setForm((v) => ({ ...v, currency_code: e.target.value.toUpperCase() }))} />
//               </label>
//               <div className="em-location-inline-actions">
//                 <button type="submit" className="em-btn em-btn-primary" disabled={Boolean(saving)}>
//                   {saving ? "Saving..." : "Save Location"}
//                 </button>
//                 <button type="button" className="em-btn" onClick={() => { setCreating(false); setForm(blank); }}>
//                   Cancel
//                 </button>
//               </div>
//             </form>
//           )}

//           <div className="em-location-master-summary">
//             <span>{loading ? "Loading locations..." : `${locations.length} total locations`}</span>
//             <span>{active.length} active · {locations.length - active.length} inactive</span>
//             <button type="button" className="em-btn" onClick={load} disabled={loading}>Refresh</button>
//           </div>

//           <div className="em-location-table-wrap em-location-master-table-wrap">
//             <table className="em-location-table">
//               <thead>
//                 <tr>
//                   <th>Location</th><th>Code</th><th>Address</th><th>Currency</th><th>Status</th>{!readOnly && <th>Actions</th>}
//                 </tr>
//               </thead>
//               <tbody>
//                 {locations.map((loc) => {
//                   const edit = editing === loc.id;
//                   const row = edit ? draft : loc;
//                   return (
//                     <tr key={loc.id || loc.location_code}>
//                       {["location_name", "location_code", "address", "currency_code"].map((key) => (
//                         <td key={key}>
//                           {edit ? (
//                             <input aria-label={key} value={row[key] || ""}
//                               onChange={(e) => setDraft((v) => ({
//                                 ...v,
//                                 [key]: key === "location_code" || key === "currency_code"
//                                   ? e.target.value.toUpperCase() : e.target.value,
//                               }))} />
//                           ) : (loc[key] || "—")}
//                         </td>
//                       ))}
//                       <td><span className={`em-location-status ${loc.status.toLowerCase()}`}>{loc.status}</span></td>
//                       {!readOnly && (
//                       <td className="em-location-row-actions">
//                         {edit ? (
//                           <>
//                             <button type="button" className="em-btn em-btn-primary" disabled={Boolean(saving)} onClick={() => save(row)}>
//                               {saving === loc.id ? "Saving..." : "Save"}
//                             </button>
//                             <button type="button" className="em-btn" onClick={() => { setEditing(""); setDraft(null); }}>Cancel</button>
//                           </>
//                         ) : (
//                           <>
//                             <button type="button" className="em-btn" disabled={Boolean(saving) || creating} onClick={() => { setEditing(loc.id); setDraft({ ...loc }); }}>
//                               Edit
//                             </button>
//                             <button type="button" className="em-btn" disabled={Boolean(saving) || creating} onClick={() => save({ ...loc, status: loc.status === "Active" ? "Inactive" : "Active" })}>
//                               {saving === loc.id ? "Saving..." : loc.status === "Active" ? "Deactivate" : "Activate"}
//                             </button>
//                           </>
//                         )}
//                       </td>
//                       )}
//                     </tr>
//                   );
//                 })}
//                 {!loading && !locations.length && <tr><td colSpan={readOnly ? 6 : 7}>No locations found.</td></tr>}
//               </tbody>
//             </table>
//           </div>
//         </section>
//       )}
//       {!managerOnly && (
//       <div className="em-location-control">
//         <div className="em-location-dropdown" ref={dropdownRef}>
//           <button
//             type="button"
//             className={`em-status-select em-location-select em-location-trigger ${triggerClassName}`}
//             aria-label={ariaLabel}
//             aria-expanded={menu}
//             disabled={loading}
//             onClick={() => setMenu((v) => !v)}
//           >
//             <span>
//               {value === "All"
//                 ? "All Locations"
//                 : (locations.find((loc) => String(loc[valueKey]) === String(value))?.location_name || value)}
//               {showCurrencyCode && value !== "All" && (() => {
//                 const selected = locations.find((loc) => String(loc[valueKey]) === String(value));
//                 return selected
//                   ? ` ${selected.currency_code ? `${selected.currency_code} · ` : ""}${selected.location_code || ""}`
//                   : "";
//               })()}
//             </span>
//             <ChevronDown size={14} />
//           </button>
//           {menu && (
//             <div className="em-location-menu" role="listbox">
//               <button
//                 type="button"
//                 role="option"
//                 aria-selected={value === "All"}
//                 onClick={() => {
//                   onChange?.("All");
//                   setMenu(false);
//                 }}
//               >
//                 <span>All Locations</span>
//                 {value === "All" && <Check size={14} />}
//               </button>
//               {active.map((loc) => (
//                 <button
//                   key={loc.id || loc.location_code}
//                   type="button"
//                   role="option"
//                   aria-selected={String(value) === String(loc[valueKey])}
//                   onClick={() => {
//                     onChange?.(loc[valueKey] || loc.location_name);
//                     setMenu(false);
//                   }}
//                 >
//                   <span>{loc.location_name}</span>
//                   {String(value) === String(loc[valueKey]) && <Check size={14} />}
//                 </button>
//               ))}

//             </div>
//           )}
//         </div>
//       </div>
//       )}
//       {modal && (
//         <div
//           className="em-location-modal-backdrop"
//           role="presentation"
//           onMouseDown={(e) => {
//             if (e.target === e.currentTarget) close();
//           }}
//         >
//           <section
//             className="em-location-modal em-location-manager"
//             role="dialog"
//             aria-modal="true"
//             aria-labelledby="em-location-modal-title"
//           >
//             <header className="em-location-modal-header">
//               <div>
//                 <h2 id="em-location-modal-title">
//                   {creating ? "Create Location" : "Manage Locations"}
//                 </h2>
//                 <p>
//                   Changes are saved to Location Master and shared across all
//                   three screens.
//                 </p>
//               </div>
//               <button
//                 type="button"
//                 className="em-btn"
//                 aria-label="Close"
//                 disabled={Boolean(saving)}
//                 onClick={close}
//               >
//                 <X size={16} />
//               </button>
//             </header>
//             {creating ? (
//               <form
//                 className="em-location-form"
//                 onSubmit={(e) => {
//                   e.preventDefault();
//                   save({ ...form, status: "Active" });
//                 }}
//               >
//                 <label>
//                   Location Name *
//                   <input
//                     required
//                     maxLength={120}
//                     value={form.location_name}
//                     onChange={(e) =>
//                       setForm((v) => ({ ...v, location_name: e.target.value }))
//                     }
//                   />
//                 </label>
//                 <label>
//                   Location Code *
//                   <input
//                     required
//                     maxLength={30}
//                     value={form.location_code}
//                     onChange={(e) =>
//                       setForm((v) => ({
//                         ...v,
//                         location_code: e.target.value.toUpperCase(),
//                       }))
//                     }
//                   />
//                 </label>
//                 <label>
//                   Address
//                   <input
//                     maxLength={250}
//                     value={form.address}
//                     onChange={(e) =>
//                       setForm((v) => ({ ...v, address: e.target.value }))
//                     }
//                   />
//                 </label>
//                 <label>
//                   Currency Code
//                   <input
//                     maxLength={10}
//                     value={form.currency_code}
//                     onChange={(e) =>
//                       setForm((v) => ({
//                         ...v,
//                         currency_code: e.target.value.toUpperCase(),
//                       }))
//                     }
//                   />
//                 </label>
//                 {error && (
//                   <div className="em-location-error" role="alert">
//                     {error}
//                   </div>
//                 )}
//                 <footer className="em-location-modal-actions">
//                   <button
//                     type="button"
//                     className="em-btn"
//                     onClick={() => setCreating(false)}
//                   >
//                     Back
//                   </button>
//                   <button
//                     type="submit"
//                     className="em-btn em-btn-primary"
//                     disabled={Boolean(saving)}
//                   >
//                     {saving ? "Saving..." : "Create Location"}
//                   </button>
//                 </footer>
//               </form>
//             ) : (
//               <div className="em-location-manager-body">
//                 <div className="em-location-manager-head">
//                   <span>{locations.length} locations</span>
//                   <button
//                     type="button"
//                     className="em-btn em-btn-primary"
//                     onClick={() => {
//                       setCreating(true);
//                       setForm(blank);
//                     }}
//                   >
//                     Add Location
//                     <Plus size={14} />
//                   </button>
//                 </div>
//                 <div className="em-location-table-wrap">
//                   <table className="em-location-table">
//                     <thead>
//                       <tr>
//                         <th>Location</th>
//                         <th>Code</th>
//                         <th>Address</th>
//                         <th>Currency Type</th>
                        <th>Display Format</th>
//                         <th>Status</th>
//                         <th>Action</th>
//                       </tr>
//                     </thead>
//                     <tbody>
//                       {locations.map((loc) => {
//                         const edit = editing === loc.id;
//                         const row = edit ? draft : loc;
//                         return (
//                           <tr key={loc.id || loc.location_code}>
//                             {[
//                               "location_name",
//                               "location_code",
//                               "address",
//                               "currency_code",
//                             ].map((key) => (
//                               <td key={key}>
//                                 {edit ? (
//                                   <input
//                                     aria-label={key}
//                                     value={row[key] || ""}
//                                     onChange={(e) =>
//                                       setDraft((v) => ({
//                                         ...v,
//                                         [key]:
//                                           key === "location_code" ||
//                                           key === "currency_code"
//                                             ? e.target.value.toUpperCase()
//                                             : e.target.value,
//                                       }))
//                                     }
//                                   />
//                                 ) : (
//                                   loc[key] || "—"
//                                 )}
//                               </td>
//                             ))}
//                             <td>
//                               <span
//                                 className={`em-location-status ${loc.status.toLowerCase()}`}
//                               >
//                                 {loc.status}
//                               </span>
//                             </td>
//                             <td className="em-location-row-actions">
//                               {edit ? (
//                                 <>
//                                   <button
//                                     type="button"
//                                     className="em-btn em-btn-primary"
//                                     disabled={Boolean(saving)}
//                                     onClick={() => save(row)}
//                                   >
//                                     {saving === loc.id ? "Saving..." : "Save"}
//                                   </button>
//                                   <button
//                                     type="button"
//                                     className="em-btn"
//                                     onClick={() => {
//                                       setEditing("");
//                                       setDraft(null);
//                                     }}
//                                   >
//                                     Cancel
//                                   </button>
//                                 </>
//                               ) : (
//                                 <>
//                                   <button
//                                     type="button"
//                                     className="em-btn"
//                                     disabled={Boolean(saving)}
//                                     onClick={() => {
//                                       setEditing(loc.id);
//                                       setDraft({ ...loc });
//                                     }}
//                                   >
//                                     Edit
//                                   </button>
//                                   <button
//                                     type="button"
//                                     className="em-btn"
//                                     disabled={Boolean(saving)}
//                                     onClick={() =>
//                                       save({
//                                         ...loc,
//                                         status:
//                                           loc.status === "Active"
//                                             ? "Inactive"
//                                             : "Active",
//                                       })
//                                     }
//                                   >
//                                     {saving === loc.id
//                                       ? "Saving..."
//                                       : loc.status === "Active"
//                                         ? "Deactivate"
//                                         : "Activate"}
//                                   </button>
//                                 </>
//                               )}
//                             </td>
//                           </tr>
//                         );
//                       })}
//                       {!locations.length && (
//                         <tr>
//                           <td colSpan={7}>No locations found.</td>
//                         </tr>
//                       )}
//                     </tbody>
//                   </table>
//                 </div>
//                 {error && (
//                   <div className="em-location-error" role="alert">
//                     {error}
//                   </div>
//                 )}
//                 <footer className="em-location-modal-actions">
//                   <button
//                     type="button"
//                     className="em-btn"
//                     onClick={close}
//                     disabled={Boolean(saving)}
//                   >
//                     Close
//                   </button>
//                 </footer>
//               </div>
//             )}
//           </section>
//         </div>
//       )}
//     </>
//   );
// }

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Info, Plus, Settings2, X } from "lucide-react";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";
import { registerLocations } from "@/lib/location-store";
import { useScreenFields } from "@/lib/access-store";
import { DEFAULT_FORMAT, currencyLabel } from "@/lib/currency-format";
import { CurrencyPreview, CurrencyTypeSelect, DisplayFormatSelect } from "./CurrencyFields";
import {
  FilterStatus,
  FilterTh,
  ResizableCols,
  filterTableCss,
  resizableTableStyle,
  useColumnResize,
  useTableFilters,
} from "./FilterableTable";
import "./employee-master-ui.css";

const blank = {
  location_name: "",
  location_code: "",
  address: "",
  currency_code: "",
  currency_display_format: DEFAULT_FORMAT,
};
const normalize = (x) => ({
  ...x,
  currency_display_format: String(x.currency_display_format || "").trim() || DEFAULT_FORMAT,
  id: String(x.id || ""),
  status:
    String(x.status || "Active").toLowerCase() === "inactive"
      ? "Inactive"
      : "Active",
});

// Location Master table: header filter (same as the Appraisal Sheet) + drag-to-resize columns.
const LOC_COLS = [
  { key: "location_name", label: "Location", kind: "text", get: (l) => l.location_name || "" },
  { key: "location_code", label: "Code", kind: "text", get: (l) => l.location_code || "" },
  { key: "address", label: "Address", kind: "text", get: (l) => l.address || "" },
  { key: "currency_code", label: "Currency Type", kind: "text", get: (l) => (l.currency_code ? currencyLabel(l.currency_code) : "") },
  { key: "currency_display_format", label: "Display Format", kind: "text", get: (l) => l.currency_display_format || "" },
  { key: "status", label: "Status", kind: "text", get: (l) => l.status || "" },
];
const LOC_WIDTHS = { location_name: 170, location_code: 110, address: 360, currency_code: 220, currency_display_format: 150, status: 120, actions: 215 };

const LOCATION_CELL_KEYS = [
  "location_name",
  "location_code",
  "address",
  "currency_code",
  "currency_display_format",
];

// One table cell of Location Master. In edit mode the two currency fields are dropdowns
// (same lists as the Zoho Creator currency field), the others are text boxes.
function LocationCell({ field, edit, row, loc, setDraft, lf }) {
  if (!edit) {
    if (field === "currency_code") return <td>{loc.currency_code ? currencyLabel(loc.currency_code) : "—"}</td>;
    return <td>{loc[field] || "—"}</td>;
  }
  if (field === "currency_code") {
    return (
      <td>
        <CurrencyTypeSelect
          {...lf.lock("Currency Code")}
          ariaLabel="Currency Type"
          value={row.currency_code}
          onChange={(code) => setDraft((v) => ({ ...v, currency_code: code }))}
        />
      </td>
    );
  }
  if (field === "currency_display_format") {
    return (
      <td>
        <DisplayFormatSelect
          {...lf.lock("Display Format")}
          ariaLabel="Display Format"
          value={row.currency_display_format}
          onChange={(format) => setDraft((v) => ({ ...v, currency_display_format: format }))}
        />
      </td>
    );
  }
  return (
    <td>
      <input
        aria-label={field}
        value={row[field] || ""}
        onChange={(e) =>
          setDraft((v) => ({
            ...v,
            [field]: field === "location_code" ? e.target.value.toUpperCase() : e.target.value,
          }))
        }
      />
    </td>
  );
}

export function LocationMasterControl({
  value = "All",
  onChange,
  ariaLabel = "Filter by location",
  valueKey = "location_name",
  showCurrencyCode = false,
  triggerClassName = "",
  managerOnly = false,
  // View-only (Access level "View"): no add / edit / activate controls.
  readOnly = false,
  showAllLocations = true,
  // Opt-in (Access screen only): with showAllLocations={false}, do not pick the first location by
  // itself; show "Select location" until the user chooses one. Default false = unchanged behaviour.
  allowEmpty = false,
  // Opt-in (top-bar Location only): { options, value, onChange }. The selected location then shows
  // a right arrow instead of the tick and opens a Cycle Type list beside the menu. Default null =
  // every other Location dropdown is unchanged.
  cycleTypeMenu = null,
}) {
  // Access -> Fields -> Location Master: Hidden fields are not shown, Read only ones are locked.
  const lf = useScreenFields("locationMaster");
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const [cycleOpen, setCycleOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [modal, setModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const tf = useTableFilters(locations, LOC_COLS);
  const rz = useColumnResize(LOC_WIDTHS);

  // fresh = true (Refresh button) skips the 60-second shared read copy, so the list is read from the server again.
  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    try {
      const data = await payrollCycleRequest("locations", { fresh: fresh === true });
      const list = (Array.isArray(data) ? data : []).map(normalize);
      setLocations(list);
      // Share Location Master with every screen's location filter. Only
      // active locations are offered; inactive selections fall back to an
      // active Location Master value.
      registerLocations(list.filter((x) => x.status === "Active"));
      setError("");
    } catch (e) {
      setError(e?.message || "Unable to load Location Master.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!menu) return undefined;

    const closeOnOutsidePointer = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setMenu(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMenu(false);
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menu]);

  const save = async (loc) => {
    const payload = {
      id: loc.id || undefined,
      location_name: String(loc.location_name || "").trim(),
      location_code: String(loc.location_code || "")
        .trim()
        .toUpperCase(),
      address: String(loc.address || "").trim(),
      currency_code: String(loc.currency_code || "")
        .trim()
        .toUpperCase(),
      currency_display_format: String(loc.currency_display_format || "").trim() || DEFAULT_FORMAT,
      status: loc.status === "Inactive" ? "Inactive" : "Active",
    };
    if (!payload.location_name || !payload.location_code) {
      setError("Location Name and Location Code are required.");
      return;
    }
    setSaving(loc.id || "new");
    setError("");
    try {
      const result = await payrollCycleRequest("locations", {
        method: "POST",
        body: payload,
      });
      await load();
      if (!loc.id) {
        onChange?.(
          valueKey === "location_code"
            ? result?.location_code || payload.location_code
            : result?.location_name || payload.location_name,
        );
      }
      setEditing("");
      setDraft(null);
      setCreating(false);
      setForm(blank);
    } catch (e) {
      setError(e?.message || "Unable to save location.");
    } finally {
      setSaving("");
    }
  };
  const close = () => {
    if (saving) return;
    setModal(false);
    setCreating(false);
    setEditing("");
    setDraft(null);
    setForm(blank);
    setError("");
  };

  useEffect(() => {
    if (!modal) return undefined;
    const closeModalOnEscape = (event) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", closeModalOnEscape);
    return () => document.removeEventListener("keydown", closeModalOnEscape);
  }, [modal, saving]);

  const active = locations.filter((x) => x.status === "Active");
  useEffect(() => {
    if (!showAllLocations && !allowEmpty && (!value || ["all", "all locations"].includes(String(value).trim().toLowerCase())) && active.length) {
      onChange?.(active[0][valueKey] || active[0].location_name);
    }
  }, [showAllLocations, value, valueKey, active, onChange]);
  const allLocationsSelected =
    !value || ["all", "all locations"].includes(String(value).trim().toLowerCase());
  // The shared selection may be held as a name or a code (set from another
  // screen), so a row is "selected" when either one matches.
  const isSelected = (loc) =>
    !allLocationsSelected &&
    [loc.location_name, loc.location_code].some(
      (key) => key && String(key).toLowerCase() === String(value).toLowerCase(),
    );

  return (
    <>
      {managerOnly && (
        <section className="em-location-master-page">
          <div className="em-location-master-page-head">
            <div className="em-location-master-titlerow">
              {loading ? (
                <span className="em-location-master-counts">Loading locations...</span>
              ) : (
                <div className="em-location-master-metrics">
                  {[
                    ["Total locations", locations.length],
                    ["Active", active.length],
                    ["Inactive", locations.length - active.length],
                  ].map(([label, n]) => (
                    <div className="em-location-metric" key={label}>
                      <strong>{n}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              )}
              <span
                className="em-info-tip"
                tabIndex={0}
                role="img"
                aria-label="Manage locations shared across Employee Master, Eligibility List, and Appraisal Cycle Master."
                data-tip="Manage locations shared across Employee Master, Eligibility List, and Appraisal Cycle Master."
              >
                <Info size={16} />
              </span>
            </div>
            <div className="em-location-master-page-actions">
              <button
                type="button"
                className="em-btn em-location-refresh"
                onClick={() => load(true)}
                disabled={loading}
              >
                Refresh
              </button>
              {!readOnly && (
                <button
                  type="button"
                  className="em-btn em-btn-primary"
                  onClick={() => {
                    setCreating((v) => !v);
                    setForm(blank);
                    setError("");
                    setEditing("");
                    setDraft(null);
                  }}
                >
                  {creating ? "Cancel Add" : "Add Location"} <Plus size={14} />
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="em-location-error" role="alert">
              {error}
            </div>
          )}

          {creating && !readOnly && (
            <form
              className="em-location-form em-location-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                save({ ...form, status: "Active" });
              }}
            >
              <label style={lf.hidden("Location Name") ? { display: "none" } : undefined}>
                Location Name *
                <input
{...lf.lock("Location Name")}
                  required
                  maxLength={120}
                  value={form.location_name}
                  onChange={(e) =>
                    setForm((v) => ({ ...v, location_name: e.target.value }))
                  }
                />
              </label>
              <label style={lf.hidden("Location Code") ? { display: "none" } : undefined}>
                Location Code *
                <input
{...lf.lock("Location Code")}
                  required
                  maxLength={30}
                  value={form.location_code}
                  onChange={(e) =>
                    setForm((v) => ({
                      ...v,
                      location_code: e.target.value.toUpperCase(),
                    }))
                  }
                />
              </label>
              <label style={lf.hidden("Address") ? { display: "none" } : undefined}>
                Address
                <input
{...lf.lock("Address")}
                  maxLength={250}
                  value={form.address}
                  onChange={(e) =>
                    setForm((v) => ({ ...v, address: e.target.value }))
                  }
                />
              </label>
              <label style={lf.hidden("Currency Code") ? { display: "none" } : undefined}>
                Currency Type
                <CurrencyTypeSelect
                  {...lf.lock("Currency Code")}
                  ariaLabel="Currency Type"
                  value={form.currency_code}
                  onChange={(code) => setForm((v) => ({ ...v, currency_code: code }))}
                />
              </label>
              <label style={lf.hidden("Display Format") ? { display: "none" } : undefined}>
                Display Format
                <DisplayFormatSelect
                  {...lf.lock("Display Format")}
                  ariaLabel="Display Format"
                  value={form.currency_display_format}
                  onChange={(format) => setForm((v) => ({ ...v, currency_display_format: format }))}
                />
              </label>
              <CurrencyPreview code={form.currency_code} format={form.currency_display_format} />
              <div className="em-location-inline-actions">
                <button
                  type="submit"
                  className="em-btn em-btn-primary"
                  disabled={Boolean(saving)}
                >
                  {saving ? "Saving..." : "Save Location"}
                </button>
                <button
                  type="button"
                  className="em-btn"
                  onClick={() => {
                    setCreating(false);
                    setForm(blank);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <style>{filterTableCss(".em-location-master-page", ".em-location-table")}</style>
          <FilterStatus tf={tf} noun="locations" />
          <div className="em-location-table-wrap em-location-master-table-wrap">
            <table
              className="em-location-table"
              style={resizableTableStyle(rz, [...LOC_COLS.map((c) => c.key), ...(readOnly ? [] : ["actions"])])}
            >
              <ResizableCols rz={rz} flexKey="address" keys={[...LOC_COLS.map((c) => c.key), ...(readOnly ? [] : ["actions"])]} />
              <thead>
                <tr>
                  {LOC_COLS.map((c) => (
                    <FilterTh key={c.key} tf={tf} rz={rz} col={c} closeOnScroll />
                  ))}
                  {!readOnly && <FilterTh tf={tf} rz={rz} noFilter col={{ key: "actions", label: "Actions" }} />}
                </tr>
              </thead>
              <tbody>
                {tf.rows.map((loc) => {
                  const edit = editing === loc.id;
                  const row = edit ? draft : loc;
                  return (
                    <tr key={loc.id || loc.location_code}>
                      {LOCATION_CELL_KEYS.map((key) => (
                        <LocationCell
                          key={key}
                          field={key}
                          edit={edit}
                          row={row}
                          loc={loc}
                          setDraft={setDraft}
                          lf={lf}
                        />
                      ))}
                      <td>
                        <span
                          className={`em-location-status ${loc.status.toLowerCase()}`}
                        >
                          {loc.status}
                        </span>
                      </td>
                      {!readOnly && (
                        <td className="em-location-row-actions">
                          {edit ? (
                            <>
                              <button
                                type="button"
                                className="em-btn em-btn-primary"
                                disabled={Boolean(saving)}
                                onClick={() => save(row)}
                              >
                                {saving === loc.id ? "Saving..." : "Save"}
                              </button>
                              <button
                                type="button"
                                className="em-btn"
                                onClick={() => {
                                  setEditing("");
                                  setDraft(null);
                                }}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="em-btn"
                                disabled={Boolean(saving) || creating}
                                onClick={() => {
                                  setEditing(loc.id);
                                  setDraft({ ...loc });
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="em-btn"
                                disabled={Boolean(saving) || creating}
                                onClick={() =>
                                  save({
                                    ...loc,
                                    status:
                                      loc.status === "Active"
                                        ? "Inactive"
                                        : "Active",
                                  })
                                }
                              >
                                {saving === loc.id
                                  ? "Saving..."
                                  : loc.status === "Active"
                                    ? "Deactivate"
                                    : "Activate"}
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {!loading && !locations.length && (
                  <tr>
                    <td colSpan={readOnly ? 6 : 7}>No locations found.</td>
                  </tr>
                )}
                {!loading && locations.length > 0 && !tf.rows.length && (
                  <tr className="ft-empty">
                    <td colSpan={readOnly ? 6 : 7}>No locations match the filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {!managerOnly && (
        <div className="em-location-control">
          <div className="em-location-dropdown" ref={dropdownRef}>
            <button
              type="button"
              className={`em-status-select em-location-select em-location-trigger ${triggerClassName}`}
              aria-label={ariaLabel}
              aria-expanded={menu}
              disabled={loading}
              onClick={() => {
                // Cycle Type list stays hidden until a location is clicked in the menu.
                if (!menu && cycleTypeMenu) setCycleOpen(false);
                setMenu((v) => !v);
              }}
            >
              <span>
                {allLocationsSelected
                  ? !showAllLocations && allowEmpty
                    ? "Select location"
                    : "All Locations"
                  : locations.find(isSelected)?.location_name || value || "Select location"}
                {cycleTypeMenu && !allLocationsSelected && ` · ${cycleTypeMenu.value}`}
                {showCurrencyCode &&
                  !allLocationsSelected &&
                  (() => {
                    const selected = locations.find(isSelected);
                    return selected
                      ? ` ${selected.currency_code ? `${selected.currency_code} · ` : ""}${selected.location_code || ""}`
                      : "";
                  })()}
              </span>
              <ChevronDown size={14} />
            </button>
            {menu && (
              <div className="em-location-menu" role="listbox">
                {showAllLocations && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={allLocationsSelected}
                    onClick={() => {
                      onChange?.("All");
                      setMenu(false);
                    }}
                  >
                    <span>All Locations</span>
                    {allLocationsSelected && <Check size={14} />}
                  </button>
                )}
                {active.map((loc) => (
                  <button
                    key={loc.id || loc.location_code}
                    type="button"
                    role="option"
                    aria-selected={isSelected(loc)}
                    onClick={() => {
                      onChange?.(loc[valueKey] || loc.location_name);
                      if (cycleTypeMenu) {
                        setCycleOpen(true); // keep the menu open to pick the Cycle Type
                      } else {
                        setMenu(false);
                      }
                    }}
                  >
                    <span>
                      {loc.location_name}
                      {cycleTypeMenu && isSelected(loc) ? ` · ${cycleTypeMenu.value}` : ""}
                    </span>
                    {isSelected(loc) && (cycleTypeMenu ? <ChevronRight size={14} /> : <Check size={14} />)}
                  </button>
                ))}
              </div>
            )}
            {menu && cycleOpen && cycleTypeMenu && !allLocationsSelected && (
              <div className="em-location-menu em-location-submenu" role="listbox" aria-label="Cycle Type">
                <div className="em-location-submenu-title">Cycle Type</div>
                {cycleTypeMenu.options.map((type) => (
                  <button
                    key={type}
                    type="button"
                    role="option"
                    aria-selected={cycleTypeMenu.value === type}
                    onClick={() => {
                      cycleTypeMenu.onChange(type);
                      setMenu(false);
                    }}
                  >
                    <span>{type}</span>
                    {cycleTypeMenu.value === type && <Check size={14} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {modal && (
        <div
          className="em-location-modal-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <section
            className="em-location-modal em-location-manager"
            role="dialog"
            aria-modal="true"
            aria-labelledby="em-location-modal-title"
          >
            <header className="em-location-modal-header">
              <div>
                <h2 id="em-location-modal-title">
                  {creating ? "Create Location" : "Manage Locations"}
                </h2>
                <p>
                  Changes are saved to Location Master and shared across all
                  three screens.
                </p>
              </div>
              <button
                type="button"
                className="em-btn"
                aria-label="Close"
                disabled={Boolean(saving)}
                onClick={close}
              >
                <X size={16} />
              </button>
            </header>
            {creating ? (
              <form
                className="em-location-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  save({ ...form, status: "Active" });
                }}
              >
                <label style={lf.hidden("Location Name") ? { display: "none" } : undefined}>
                  Location Name *
                  <input
{...lf.lock("Location Name")}
                    required
                    maxLength={120}
                    value={form.location_name}
                    onChange={(e) =>
                      setForm((v) => ({ ...v, location_name: e.target.value }))
                    }
                  />
                </label>
                <label style={lf.hidden("Location Code") ? { display: "none" } : undefined}>
                  Location Code *
                  <input
{...lf.lock("Location Code")}
                    required
                    maxLength={30}
                    value={form.location_code}
                    onChange={(e) =>
                      setForm((v) => ({
                        ...v,
                        location_code: e.target.value.toUpperCase(),
                      }))
                    }
                  />
                </label>
                <label style={lf.hidden("Address") ? { display: "none" } : undefined}>
                  Address
                  <input
{...lf.lock("Address")}
                    maxLength={250}
                    value={form.address}
                    onChange={(e) =>
                      setForm((v) => ({ ...v, address: e.target.value }))
                    }
                  />
                </label>
                <label style={lf.hidden("Currency Code") ? { display: "none" } : undefined}>
                  Currency Type
                  <CurrencyTypeSelect
                    {...lf.lock("Currency Code")}
                    ariaLabel="Currency Type"
                    value={form.currency_code}
                    onChange={(code) => setForm((v) => ({ ...v, currency_code: code }))}
                  />
                </label>
                <label style={lf.hidden("Display Format") ? { display: "none" } : undefined}>
                  Display Format
                  <DisplayFormatSelect
                    {...lf.lock("Display Format")}
                    ariaLabel="Display Format"
                    value={form.currency_display_format}
                    onChange={(format) => setForm((v) => ({ ...v, currency_display_format: format }))}
                  />
                </label>
                <CurrencyPreview code={form.currency_code} format={form.currency_display_format} />
                {error && (
                  <div className="em-location-error" role="alert">
                    {error}
                  </div>
                )}
                <footer className="em-location-modal-actions">
                  <button
                    type="button"
                    className="em-btn"
                    onClick={() => setCreating(false)}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="em-btn em-btn-primary"
                    disabled={Boolean(saving)}
                  >
                    {saving ? "Saving..." : "Create Location"}
                  </button>
                </footer>
              </form>
            ) : (
              <div className="em-location-manager-body">
                <div className="em-location-manager-head">
                  <span>{locations.length} locations</span>
                  <button
                    type="button"
                    className="em-btn em-btn-primary"
                    onClick={() => {
                      setCreating(true);
                      setForm(blank);
                    }}
                  >
                    Add Location
                    <Plus size={14} />
                  </button>
                </div>
                <div className="em-location-table-wrap">
                  <table className="em-location-table">
                    <thead>
                      <tr>
                        <th>Location</th>
                        <th>Code</th>
                        <th>Address</th>
                        <th>Currency Type</th>
                        <th>Display Format</th>
                        <th>Status</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {locations.map((loc) => {
                        const edit = editing === loc.id;
                        const row = edit ? draft : loc;
                        return (
                          <tr key={loc.id || loc.location_code}>
                            {LOCATION_CELL_KEYS.map((key) => (
                              <LocationCell
                                key={key}
                                field={key}
                                edit={edit}
                                row={row}
                                loc={loc}
                                setDraft={setDraft}
                                lf={lf}
                              />
                            ))}
                            <td>
                              <span
                                className={`em-location-status ${loc.status.toLowerCase()}`}
                              >
                                {loc.status}
                              </span>
                            </td>
                            <td className="em-location-row-actions">
                              {edit ? (
                                <>
                                  <button
                                    type="button"
                                    className="em-btn em-btn-primary"
                                    disabled={Boolean(saving)}
                                    onClick={() => save(row)}
                                  >
                                    {saving === loc.id ? "Saving..." : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    className="em-btn"
                                    onClick={() => {
                                      setEditing("");
                                      setDraft(null);
                                    }}
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="em-btn"
                                    disabled={Boolean(saving)}
                                    onClick={() => {
                                      setEditing(loc.id);
                                      setDraft({ ...loc });
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="em-btn"
                                    disabled={Boolean(saving)}
                                    onClick={() =>
                                      save({
                                        ...loc,
                                        status:
                                          loc.status === "Active"
                                            ? "Inactive"
                                            : "Active",
                                      })
                                    }
                                  >
                                    {saving === loc.id
                                      ? "Saving..."
                                      : loc.status === "Active"
                                        ? "Deactivate"
                                        : "Activate"}
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {!locations.length && (
                        <tr>
                          <td colSpan={7}>No locations found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {error && (
                  <div className="em-location-error" role="alert">
                    {error}
                  </div>
                )}
                <footer className="em-location-modal-actions">
                  <button
                    type="button"
                    className="em-btn"
                    onClick={close}
                    disabled={Boolean(saving)}
                  >
                    Close
                  </button>
                </footer>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}