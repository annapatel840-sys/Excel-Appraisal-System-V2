import { useCallback, useEffect, useRef, useState } from "react";
import { STORE_KEYS, isRemovedRequestType, levelsFor, titleCase, writeStore } from "./exceptionalConfigStore";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";

/*
 * HR Operations › Exceptional › Configuration
 *
 * One screen, two sections (previously two tabs):
 *   1. Statuses                    – name, colour, budget bucket and
 *                                    Tech-ED edit rights of every step
 *   2. Request types and reasons   – request types HR switches on/off and the
 *                                    reasons a Tech-ED picks from
 *
 * Settings are read/written through loadConfig / saveConfig below. They are
 * kept in this browser's localStorage for now; to move them to Catalyst,
 * replace those two functions (the rest of the screen does not change).
 */

const STORAGE_KEY = "exceptional-config-v1";

const SWATCHES = [
  "#CBD2DC", "#9DB7E0", "#7DA0CC", "#4A78B5", "#102a43",
  "#F0B37E", "#B4540A", "#B42318", "#9CA3AF", "#15803D",
];

const BUCKETS = [
  ["approved", "Used – Approved"],
  ["reserved", "Used – Reserved (sent)"],
  ["pipeline", "Not used – Draft (not reserved)"],
  ["released", "Ignored (money released)"],
];

const DEFAULT_CONFIG = {
  bkt: {
    approved: "Approved",
    reserved: "Reserved (sent)",
    pipeline: "Draft (not reserved)",
  },
  over: "warn",
  // Built-in steps, commented out for now: steps come from the Exceptional_Statuses table.
  // sts: {
  //   Draft: { name: "Draft", color: "#CBD2DC", bucket: "pipeline", edit: true, help: "Saved, not sent" },
  //   "In approval": { name: "With {level}", color: "#7DA0CC", bucket: "reserved", edit: false, help: "Waiting at an approval level" },
  //   "Sent back": { name: "Sent Back", color: "#F0B37E", bucket: "reserved", edit: true, help: "Returned to the Tech-ED" },
  //   Approved: { name: "Approved", color: "#102a43", bucket: "approved", edit: false, help: "All levels approved" },
  //   Rejected: { name: "Rejected", color: "#B42318", bucket: "released", edit: false, help: "Stopped by an approver" },
  //   Withdrawn: { name: "Withdrawn", color: "#9CA3AF", bucket: "released", edit: true, help: "Pulled back by the Tech-ED or System" },
  //   Cancelled: { name: "Cancelled", color: "#6B7280", bucket: "released", edit: false, help: "An approved request cancelled after approval" },
  // },
  sts: {},
  rtypes: [
    { name: "Counter Offer", on: true, levels: 3, locked: true },
    { name: "Delegation", on: true, levels: 1 },
    { name: "Other", on: true, levels: 1 },
  ],
  reasons: [
    "Competing offer in hand",
    "Retention risk (no offer yet)",
    "Market correction",
    "Promotion / scope change",
  ],
  log: [],
};

function loadConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      return {
        ...DEFAULT_CONFIG,
        ...raw,
        bkt: { ...DEFAULT_CONFIG.bkt, ...(raw.bkt || {}) },
        sts: {},
        rtypes: (Array.isArray(raw.rtypes) ? raw.rtypes : DEFAULT_CONFIG.rtypes).filter((t) => !isRemovedRequestType(t.name)),
      };
    }
  } catch {
    /* fall through to defaults */
  }
  return DEFAULT_CONFIG;
}

function saveConfig(config) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    /* storage blocked: the screen still works for this visit */
  }
}

async function statusRequest(steps, remove) {
  const response = await catalystFetch(new URL(catalystFunctionUrl("statusapi")), steps || remove
    ? { method: "POST", signal: AbortSignal.timeout(20000), headers: { "Content-Type": "application/json" }, body: JSON.stringify(remove ? { remove } : { steps }) }
    : { method: "GET", signal: AbortSignal.timeout(20000) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || `statusapi failed (HTTP ${response.status})`);
  return payload;
}

const toRow = (key, x, i) => ({
  step_name: key, description: x.help, shown_as: x.name,
  colour: x.color, budget_bucket: x.bucket, can_edit: !!x.edit, sort_order: i + 1,
  is_system: false, is_active: !x.inactive,
});

const fromRows = (rows) => Object.fromEntries(rows.map((r) => [r.step_name, {
  help: r.description || "", name: r.shown_as || r.step_name, color: r.colour || "#CBD2DC",
  bucket: r.budget_bucket || "pipeline", edit: r.can_edit, inactive: !r.is_active,
}]));

const isDark = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 150;
};

const stamp = () =>
  new Date().toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

const inputCls =
  "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500";
const thCls = "border-b border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-bold text-[#12304F]";
const tdCls = "border-b border-slate-100 px-3 py-2 align-middle text-sm";
const hint = "text-xs text-slate-500";

function SectionHead({ title, description }) {
  return (
    <div className="mb-3">
      <h3 className="text-base font-bold text-[#12304F]">{title}</h3>
      <p className={hint}>{description}</p>
    </div>
  );
}

export function ExceptionalConfigPage({ readOnly = false, actor = "HR", onOpenRoute }) {
  const [config, setConfig] = useState(loadConfig);
  const [sub, setSub] = useState("statuses"); // statuses | requests

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  // Statuses live in the Catalyst table; load once, then save whatever changes.
  const [adding, setAdding] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const saved = useRef({}); // step_name -> JSON of the row last stored
  const ids = useRef({}); // step_name -> ROWID
  const gone = useRef(new Set()); // deleted or renamed, never save these again
  const queue = useRef(Promise.resolve()); // one save at a time, so a step is never inserted twice

  useEffect(() => {
    statusRequest()
      .then(({ data: rows }) => {
        const stored = fromRows(rows);
        rows.forEach((r) => { ids.current[r.step_name] = String(r.ROWID); });
        Object.keys(stored).forEach((k, i) => { saved.current[k] = JSON.stringify(toRow(k, stored[k], i)); });
        setConfig((prev) => ({ ...prev, sts: stored }));
        setReady(true);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!ready || readOnly) return undefined;
    const timer = setTimeout(() => {
      const changed = Object.entries(config.sts)
        .map(([k, x], i) => toRow(k, x, i))
        .filter((r) => saved.current[r.step_name] !== JSON.stringify(r));
      if (!changed.length) return;
      changed.forEach((r) => { saved.current[r.step_name] = JSON.stringify(r); });
      queue.current = queue.current
        .then(() => {
          const live = changed.filter((r) => !gone.current.has(r.step_name));
          return live.length ? statusRequest(live.map((r) => ({ ...r, ROWID: ids.current[r.step_name] }))) : { ids: {} };
        })
        .then((result) => {
          Object.assign(ids.current, result.ids);
          setError("");
        })
        .catch((e) => {
          changed.forEach((r) => { delete saved.current[r.step_name]; });
          setError(e.message);
        });
    }, 800);
    return () => clearTimeout(timer);
  }, [config.sts, ready, readOnly]);

  const addStep = async () => {
    const title = adding.title.trim();
    if (!title) return setAdding({ ...adding, error: "Enter a step name." });
    if (adding.busy) return;
    const taken = Object.entries(config.sts).some(
      ([k]) => k !== adding.editing && k.toLowerCase() === title.toLowerCase(),
    );
    if (taken) return setAdding({ ...adding, error: "A step with this name already exists." });
    const key = title.slice(0, 50);
    const old = adding.editing;
    const step = { help: adding.help.trim(), name: adding.name.trim() || title, color: adding.color, bucket: adding.bucket, edit: adding.edit, inactive: !!config.sts[old]?.inactive };
    const entries = Object.entries(config.sts);
    const at = old ? entries.findIndex(([k]) => k === old) : entries.length;
    entries.splice(at, old ? 1 : 0, [key, step]);
    const row = toRow(key, step, at);
    setAdding({ ...adding, busy: true, error: "" });
    try {
      await queue.current;
      const rowId = ids.current[old];
      const result = await statusRequest([{ ...row, ROWID: rowId }]);
      if (old && old !== key) {
        gone.current.add(old);
        delete ids.current[old];
        delete saved.current[old];
      }
      gone.current.delete(key);
      Object.assign(ids.current, rowId ? { [key]: rowId } : result.ids);
      saved.current[key] = JSON.stringify(row);
      change(old ? `Step edited: ${key}` : `Step added: ${key}`, (c) => ({ ...c, sts: Object.fromEntries(entries) }));
      setAdding(null);
    } catch (e) {
      setAdding({ ...adding, busy: false, error: `Not saved: ${e.message}` });
    }
  };

  const editStep = (step, x) =>
    setAdding({ editing: step, title: step, help: x.help, name: x.name, color: x.color, bucket: x.bucket, edit: x.edit });

  const deleteStep = (step) => {
    if (!window.confirm(`Delete the step "${step}"? This also deletes it from the Catalyst table.`)) return;
    gone.current.add(step);
    queue.current = queue.current
      .then(() => (ids.current[step] ? statusRequest(null, ids.current[step]) : Promise.reject(new Error("Reload the page, then delete again."))))
      .then(() => {
        delete ids.current[step];
        delete saved.current[step];
        change(`Step deleted: ${step}`, (c) => {
          const sts = { ...c.sts };
          delete sts[step];
          return { ...c, sts };
        });
        setAdding((v) => (v?.editing === step ? null : v));
        setError("");
      })
      .catch((e) => {
        gone.current.delete(step);
        setError(`Not deleted: ${e.message}`);
      });
  };

  // Apply a change and record it in the change log (consecutive duplicates skipped).
  const change = useCallback(
    (what, update) =>
      setConfig((prev) => {
        const next = update(prev);
        const last = prev.log[prev.log.length - 1];
        return last && last.what === what
          ? next
          : { ...next, log: [...prev.log, { at: stamp(), by: actor, what }].slice(-100) };
      }),
    [actor],
  );

  const setBkt = (key, value) =>
    change(`Budget label ${key} → ${value}`, (c) => ({ ...c, bkt: { ...c.bkt, [key]: value } }));
  const setOver = (value) =>
    change(`Over allocation → ${value === "block" ? "block sending" : "warn only"}`, (c) => ({ ...c, over: value }));
  const setSts = (step, field, value, label) =>
    change(`Status ${step} · ${field} → ${label ?? value}`, (c) => ({
      ...c,
      sts: { ...c.sts, [step]: { ...c.sts[step], [field]: value } },
    }));
  const setRtype = (i, patch, what) =>
    change(what, (c) => ({ ...c, rtypes: c.rtypes.map((t, idx) => (idx === i ? { ...t, ...patch } : t)) }));
  const addRtype = () =>
    change("Request type added", (c) => {
      let n = c.rtypes.length;
      while (c.rtypes.some((t) => t.name === `New type ${n}`)) n += 1;
      return { ...c, rtypes: [...c.rtypes, { name: `New type ${n}`, on: true, levels: 1 }] };
    });
  const setReason = (i, value) => {
    if (!value.trim()) return;
    change(`Reason “${config.reasons[i]}” → “${value.trim()}”`, (c) => ({
      ...c,
      reasons: c.reasons.map((r, idx) => (idx === i ? value : r)),
    }));
  };
  const addReason = () =>
    change("Reason added", (c) => ({ ...c, reasons: [...c.reasons, `New reason ${c.reasons.length + 1}`] }));
  const removeReason = (i) => {
    if (config.reasons.length < 2) return; // keep at least one reason
    change(`Reason removed: “${config.reasons[i]}”`, (c) => ({
      ...c,
      reasons: c.reasons.filter((_, idx) => idx !== i),
    }));
  };

  const overSelect = (
    <select
      className={`${inputCls} w-64`}
      value={config.over}
      disabled={readOnly}
      onChange={(e) => setOver(e.target.value)}
    >
      <option value="warn">Warn only, nothing is blocked</option>
      <option value="block">Block sending for approval</option>
    </select>
  );

  return (
    <div className="space-y-8 p-1 font-sans">
      {readOnly && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          View only. Only HR can change these settings.
        </div>
      )}

      <div className="flex gap-6 border-b border-slate-200" role="tablist" aria-label="Configuration">
        {[
          ["statuses", "Statuses"],
          ["requests", "Request Types and Reasons"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={sub === key}
            onClick={() => setSub(key)}
            className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold ${
              sub === key ? "border-[#12304F] text-[#12304F]" : "border-transparent text-slate-500 hover:text-[#12304F]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ───────── 1. Statuses ───────── */}
      {sub === "statuses" && (
      <section>
        <div className="flex items-start justify-between gap-4">
        <SectionHead
          title="Statuses"
          description="Each status decides what it is called, its colour, whether its amount counts against the budget, and whether the Tech-ED can still edit. Add your own steps, and set how each one is shown and counted."
        />
        {!readOnly && (
          <button
            type="button"
            onClick={() => setAdding({ title: "", help: "", name: "", color: SWATCHES[0], bucket: "pipeline", edit: false })}
            className="shrink-0 rounded-md border border-dashed border-teal-500 px-3 py-1.5 text-sm font-bold text-teal-600 hover:bg-teal-50"
          >
            + Add Steps
          </button>
        )}
        </div>
        {error && <p className="mb-2 text-xs font-semibold text-red-700">Statuses table: {error}</p>}
        {adding && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-3">
            <input autoFocus maxLength={50} className={`${inputCls} w-56`} placeholder="Step name" value={adding.title}
              onChange={(e) => setAdding({ ...adding, title: e.target.value, error: "" })} />
            <input maxLength={255} className={`${inputCls} min-w-64 flex-1`} placeholder="Short description" value={adding.help}
              onChange={(e) => setAdding({ ...adding, help: e.target.value })} />
            <input maxLength={50} className={`${inputCls} w-44`} placeholder="Shown as" value={adding.name}
              onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
            <div className="flex gap-1">
              {SWATCHES.map((c) => (
                <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setAdding({ ...adding, color: c })}
                  className={`size-5 rounded-md border-2 ${adding.color === c ? "border-amber-500" : "border-transparent"}`}
                  style={{ background: c }} />
              ))}
            </div>
            <select className={`${inputCls} w-56`} value={adding.bucket} onChange={(e) => setAdding({ ...adding, bucket: e.target.value })}>
              {BUCKETS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
            <label className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={adding.edit} onChange={(e) => setAdding({ ...adding, edit: e.target.checked })} />
              Tech-ED can edit
            </label>
            <div className="ml-auto flex gap-2">
              <button type="button" onClick={addStep} className="h-9 rounded-md bg-teal-600 px-4 text-sm font-bold text-white">{adding.busy ? "Saving…" : adding.editing ? "Save" : "Add"}</button>
              <button type="button" onClick={() => setAdding(null)} className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm">Cancel</button>
            </div>
            {adding.error && <span className="text-xs text-red-700">{adding.error}</span>}
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          {[
            ["approved", "Counted as Used – Final"],
            ["reserved", "Counted as Used – Held While in Approval"],
            ["pipeline", "Shown, Not Counted"],
          ].map(([key, label]) => (
            <label key={key} className="block text-xs font-bold text-[#12304F]">
              {label}
              <input
                className={`${inputCls} mt-1 w-full font-normal`}
                value={config.bkt[key]}
                disabled={readOnly}
                onChange={(e) => setBkt(key, e.target.value)}
              />
            </label>
          ))}
          <label className="block text-xs font-bold text-[#12304F]">
            When a Tech-ED Goes Over Their Budget
            <div className="mt-1 [&>select]:w-full">{overSelect}</div>
          </label>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr>
                {["Step in the Process", "Shown As", "Colour", "Counts Against Budget As", "Tech-ED Can Edit", "Preview", "Actions"].map((h) => (
                  <th key={h} className={thCls}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!Object.keys(config.sts).length && (
                <tr>
                  <td colSpan={7} className={`${tdCls} text-center text-slate-500`}>
                    {ready ? "No steps yet. Use + Add Steps." : error ? "Steps could not be loaded." : "Loading steps…"}
                  </td>
                </tr>
              )}
              {Object.entries(config.sts).map(([step, x]) => {
                const label = x.name.replace("{level}", "HR");
                return (
                  <tr key={step} className="even:bg-slate-50/60">
                    <td className={tdCls}>
                      <b className="text-[#12304F]">{step}</b>
                      <span className={`block ${hint}`}>{x.help}</span>
                    </td>
                    <td className={tdCls}>
                      <input
                        className={`${inputCls} w-44`}
                        value={x.name}
                        disabled={readOnly}
                        onChange={(e) => setSts(step, "name", e.target.value)}
                      />
                    </td>
                    <td className={tdCls}>
                      <div className="flex gap-1">
                        {SWATCHES.map((c) => (
                          <button
                            key={c}
                            type="button"
                            disabled={readOnly}
                            aria-label={`${step} colour ${c}`}
                            onClick={() => setSts(step, "color", c)}
                            className={`size-5 rounded-md border-2 ${x.color === c ? "border-amber-500 ring-1 ring-amber-300" : "border-transparent"}`}
                            style={{ background: c }}
                          />
                        ))}
                      </div>
                    </td>
                    <td className={tdCls}>
                      <select
                        className={`${inputCls} w-56`}
                        value={x.bucket}
                        disabled={readOnly}
                        onChange={(e) =>
                          setSts(step, "bucket", e.target.value, BUCKETS.find((b) => b[0] === e.target.value)?.[1])
                        }
                      >
                        {BUCKETS.map(([value, text]) => (
                          <option key={value} value={value}>{text}</option>
                        ))}
                      </select>
                    </td>
                    <td className={tdCls}>
                      {/* Locked steps, commented out for now
                      {step === "In approval" ? (
                        <span className={hint}>No – locked while with an approver; Edit brings it back to Draft</span>
                      ) : step === "Approved" || step === "Rejected" ? (
                        <span className={hint}>No – final, cannot be reopened</span>
                      ) : (
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={!!x.edit}
                          disabled={readOnly}
                          onChange={(e) =>
                            setSts(step, "edit", e.target.checked, e.target.checked ? "editable" : "not editable")
                          }
                        />
                      )}
                      */}
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={!!x.edit}
                        disabled={readOnly}
                        onChange={(e) => setSts(step, "edit", e.target.checked, e.target.checked ? "editable" : "not editable")}
                      />
                    </td>
                    <td className={tdCls}>
                      <span
                        className="inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{ background: x.color, color: isDark(x.color) ? "#fff" : "#102a43" }}
                      >
                        {label}
                      </span>
                    </td>
                    <td className={tdCls}>
                      {!readOnly && (
                        <div className="flex gap-2 whitespace-nowrap text-xs font-bold">
                          <button type="button" className="rounded-md border border-slate-300 px-2 py-1" onClick={() => editStep(step, x)}>Edit</button>
                          <button type="button" className="rounded-md border border-amber-500 px-2 py-1 text-amber-700"
                            onClick={() => setSts(step, "inactive", !x.inactive, x.inactive ? "active" : "inactive")}>
                            {x.inactive ? "Activate" : "Make inactive"}
                          </button>
                          <button type="button" className="rounded-md border border-red-600 px-2 py-1 text-red-700" onClick={() => deleteStep(step)}>Remove</button>
                        </div>
                      )}
                      {x.inactive && <span className={`block ${hint}`}>Inactive</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={`mt-2 ${hint}`}>
          {"{level}"} in a name is replaced by the approval level the request is waiting at, e.g. “With Finance”.
        </p>
      </section>
      )}

      {/* ───────── 2. Request types and reasons ───────── */}
      {sub === "requests" && (
      <section>
        <SectionHead
          title="Request Types and Reasons"
          description="Types switched off are hidden from the Request tab. Reasons are the list a Tech-ED picks from on the sheet and in the panel, and the bars on the Overview."
        />
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
          <div>
            <h4 className="mb-2 text-sm font-bold text-[#12304F]">Request Types</h4>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={thCls}>On</th>
                  <th className={thCls}>Name</th>
                  <th className={thCls}>Approval Levels</th>
                </tr>
              </thead>
              <tbody>
                {config.rtypes.map((t, i) => (
                  <tr key={i}>
                    <td className={tdCls}>
                      {t.locked ? (
                        <span className={hint}>Always</span>
                      ) : (
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={t.on}
                          disabled={readOnly}
                          onChange={(e) =>
                            setRtype(i, { on: e.target.checked }, `Request type ${t.name} → ${e.target.checked ? "on" : "off"}`)
                          }
                        />
                      )}
                    </td>
                    <td className={tdCls}>
                      {t.locked ? (
                        <>
                          <b className="text-[#12304F]">{titleCase(t.name)}</b>
                          <span className={`block ${hint}`}>Employees added with + Add employee</span>
                        </>
                      ) : (
                        <input
                          className={`${inputCls} w-52`}
                          value={t.name}
                          disabled={readOnly}
                          onChange={(e) => e.target.value.trim() && setRtype(i, { name: e.target.value }, `Request type ${t.name} → ${e.target.value}`)}
                        />
                      )}
                    </td>
                    <td className={tdCls}>
                      {levelsFor(t.name)}
                      {onOpenRoute && (
                        <>
                          {" · "}
                          <button
                            type="button"
                            className="font-semibold text-blue-700 hover:underline"
                            onClick={() => {
                              writeStore(STORE_KEYS.process, t.name);
                              onOpenRoute();
                            }}
                          >
                            set route ›
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && (
              <button
                type="button"
                onClick={addRtype}
                className="mt-2 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50"
              >
                + Add Request Type
              </button>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-sm font-bold text-[#12304F]">Reasons</h4>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={thCls}>Reason</th>
                  <th className={thCls} />
                </tr>
              </thead>
              <tbody>
                {config.reasons.map((r, i) => (
                  <tr key={i}>
                    <td className={tdCls}>
                      <input
                        className={`${inputCls} w-full max-w-sm`}
                        defaultValue={r}
                        key={r}
                        disabled={readOnly}
                        onBlur={(e) => e.target.value !== r && setReason(i, e.target.value)}
                      />
                    </td>
                    <td className={tdCls}>
                      {!readOnly && (
                        <button
                          type="button"
                          aria-label={`Remove reason ${r}`}
                          disabled={config.reasons.length < 2}
                          onClick={() => removeReason(i)}
                          className="size-7 rounded-full border border-red-300 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40"
                        >
                          ✕
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && (
              <button
                type="button"
                onClick={addReason}
                className="mt-2 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50"
              >
                + Add Reason
              </button>
            )}
          </div>
        </div>
      </section>
      )}

      {/* ───────── Change log ───────── */}
      {config.log.length > 0 && (
        <section className="border-t border-slate-200 pt-4">
          <h4 className="mb-1 text-sm font-bold text-[#12304F]">Change Log</h4>
          {config.log.slice(-12).reverse().map((x, i) => (
            <div key={i} className={`py-0.5 ${hint}`}>
              {x.at} · {x.by} · {x.what}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export default ExceptionalConfigPage;