import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import "./employee-master-ui.css";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { getAdminState } from "@/lib/access-admin-api";
import {
  EMAIL_RE, ROW_ROLES, STORE_KEYS, TH_ON, TRIGGERS, TX_DEFAULT, TX_NAMES,
  clone, defaultFlow, loadMatrix, makeLevel, readStore, requestTypeNames, stamp, titleCase, writeStore,
} from "./exceptionalConfigStore";

/*
 * HR Operations › Exceptional › Approval matrix
 * For each request type: the approval levels (top to bottom), who approves,
 * the threshold that decides whether a level applies, and the actions allowed.
 * Also the shared Roles list, and what each action asks for (the Blueprint).
 */

const inr = (n) => Number(n || 0).toLocaleString("en-IN");
const inputCls = "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500";
const hint = "text-xs text-slate-500";

// (i) icon with a small pop-up: opens on hover, focus or click.
function InfoTip({ label, children }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex items-center" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="flex size-5 items-center justify-center rounded-full text-slate-500 hover:text-[#12304F]"
      >
        <Info size={16} />
      </button>
      {open && (
        <span role="tooltip" className="absolute left-0 top-full z-50 mt-1 w-[280px] rounded-lg border border-slate-200 bg-white p-2.5 text-xs font-medium leading-relaxed text-slate-600 shadow-lg">
          {children}
        </span>
      )}
    </span>
  );
}
const thCls = "px-3 py-2 text-left text-xs font-bold text-slate-500";

function Seg({ value, options, onChange, disabled }) {
  return (
    <span className="inline-flex overflow-hidden rounded-md border border-slate-300">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          disabled={disabled}
          onClick={() => onChange(v)}
          className={`px-2.5 py-1.5 text-xs font-bold ${value === v ? "bg-[#12304F] text-white" : "bg-white text-slate-600"} disabled:opacity-60`}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

const thText = (v) => {
  if (!v.th) return "Every request";
  const name = (TH_ON.find((x) => x[0] === v.on) || [0, v.on])[1];
  return `${name} above ${v.type === "pct" ? `${+v.val || 0}% of Current Annual Base Pay` : inr(+v.val || 0)}`;
};

// The Blueprint for one trigger: "starter" is whoever sends the request (the trigger), so the wording follows the tab.
const txFields = (starter) => ({
  send: { who: starter, during: [["eff", "Effective date"], ["just", "Justification"]], to: "With the first level that applies", after: [["emailNext", "Email the next approver"], ["reserve", "Reserve the Delta from the Exceptional budget"]] },
  resend: { who: starter, during: [["eff", "Effective date"], ["just", "Justification"]], to: "With the level that sent it back", after: [["emailNext", "Email the next approver"]] },
  approve: { who: "The approver at the level", during: [["remark", "Remark"]], to: "With the next level, or Approved after the last", after: [["emailNext", "Email the next approver"], ["emailTE", `Email the ${starter}`]] },
  back: { who: "The approver at the level", during: [["remark", "Remark"]], to: `Sent back (to the ${starter})`, after: [["emailTE", `Email the ${starter}`]] },
  reject: { who: "The approver at the level", during: [["reason", "Reason"]], to: "Rejected (end)", after: [["emailTE", `Email the ${starter}`], ["release", "Release the reserved budget", true]] },
  withdraw: { who: starter, during: [["reason", "Reason"]], to: "Withdrawn (end)", after: [["emailNext", "Email the next approver"], ["release", "Release the reserved budget", true]] },
});

// Same order as the Access screen: role override, Catalyst role, then Delegation.
function roleKeyOf(p, access, roles) {
  const override = (access.overrides || []).find((o) => o.type === "role" && o.empId === p.empId && (!o.to || o.to >= access.today));
  const given = override && roles.find((r) => r.key === override.value || (override.value.length >= 20 && r.key.startsWith(override.value)));
  const name = String(p.catalystRole || "").trim().toLowerCase();
  if (name === "location hr") return "locationHr";
  if (given) return given.key;
  if (name === "hr" || name === "global hr") return "hr";
  const match = name && roles.find((r) => r.source === "catalyst" && String(r.catalystRole || "").toLowerCase() === name);
  if (match) return match.key;
  if (access.deleg?.techEd?.[p.empId] != null) return "techEd";
  if (access.deleg?.compMgr?.[p.empId] != null) return "compMgr";
  return "";
}

// The Approval_Matrix table (statusapi) holds one row per level and is the source of truth.
const matrixUrl = (view) => {
  const url = new URL(catalystFunctionUrl("statusapi"));
  if (view) url.searchParams.set("view", view);
  return url;
};
const DEFAULT_TRIGGER = "Tech-ED"; // rows saved without a trigger belong to this one
const sameTrigger = (a, b) => String(a || DEFAULT_TRIGGER).toLowerCase() === String(b || DEFAULT_TRIGGER).toLowerCase();
const toLevel = (row) => makeLevel(row.label, row.role, {
  rowId: row.rowId, who: row.who, name: row.name, email: row.email, th: row.th, on: row.on, type: row.type, val: row.val, acts: row.acts,
  people: (row.emails || []).map((e) => ({ name: e, email: e })),
});

export function ExceptionalApprovalMatrixPage({ readOnly: viewOnly = false, actor = "HR" }) {
  const [saved, setSaved] = useState(loadMatrix);
  const [draft, setDraft] = useState(() => clone(loadMatrix()));
  const processes = ["Counter Offer"];
  const process = processes[0];
  const [activeTrigger, setActiveTrigger] = useState(DEFAULT_TRIGGER); // the trigger tab being shown
  const [adding, setAdding] = useState(false); // the Add Trigger picker is open
  const [pick, setPick] = useState("");
  const [editing, setEditing] = useState(""); // id of the one unfrozen level
  const [access, setAccess] = useState(null); // roles and people from Access
  const [loadError, setLoadError] = useState("");
  const [tableReady, setTableReady] = useState(false); // the levels have been read from the table
  const [busy, setBusy] = useState(false);
  const readOnly = viewOnly || !tableReady; // locked until the table has been read
  useEffect(() => {
    getAdminState().then(setAccess).catch((e) => setLoadError(e.message));
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const url = matrixUrl("matrix");
        url.searchParams.set("trigger", "all"); // every trigger's levels, grouped below
        const response = await catalystFetch(url);
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.success) throw new Error(body?.message || `HTTP ${response.status}`);
        if (!alive) return;
        const next = clone(loadMatrix());
        const levelsBy = { [DEFAULT_TRIGGER]: [] };
        body.data.forEach((row) => {
          const name = row.trigger || DEFAULT_TRIGGER;
          const key = Object.keys(levelsBy).find((k) => sameTrigger(k, name)) || name;
          (levelsBy[key] = levelsBy[key] || []).push(toLevel(row));
        });
        next.flows[process] = { ...(next.flows[process] || defaultFlow()), levels: levelsBy[DEFAULT_TRIGGER], levelsBy };
        writeStore(STORE_KEYS.matrix, next); // the Send for approval dialog reads this copy
        setSaved(next);
        setDraft(clone(next));
        setTableReady(true);
      } catch (e) {
        if (alive) setLoadError(`Could not read the Approval_Matrix table: ${e.message}`);
      }
    })();
    return () => { alive = false; };
  }, []);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false); // the Audit side panel
  const [auditInfo, setAuditInfo] = useState(false); // the (i) beside the Audit title
  const [error, setError] = useState("");

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const flow = draft.flows[process] || defaultFlow();
  const levelsBy = flow.levelsBy || { [DEFAULT_TRIGGER]: flow.levels || [] };
  const triggers = Object.keys(levelsBy);
  const levels = levelsBy[activeTrigger] || [];
  const isDefaultTrigger = sameTrigger(activeTrigger, DEFAULT_TRIGGER);
  const tx = flow.txBy?.[activeTrigger] || (isDefaultTrigger ? flow.tx : null) || TX_DEFAULT;
  const blueprint = txFields(activeTrigger);
  const roles = (access?.roles || []).filter((r) => !r.retired);
  const roleNames = roles.map((r) => r.label);

  const patchFlow = (fn) =>
    setDraft((d) => {
      const next = clone(d);
      const f = next.flows[process] || defaultFlow();
      f.levelsBy = f.levelsBy || { [DEFAULT_TRIGGER]: f.levels || [] };
      f.levelsBy[activeTrigger] = f.levelsBy[activeTrigger] || [];
      f.levels = f.levelsBy[activeTrigger]; // the editors below work on the active trigger's list
      f.txBy = f.txBy || { [DEFAULT_TRIGGER]: f.tx || clone(TX_DEFAULT) }; // Blueprint ticks, one set per trigger
      f.txBy[activeTrigger] = f.txBy[activeTrigger] || clone(TX_DEFAULT);
      f.tx = f.txBy[activeTrigger];
      fn(f);
      f.levels = f.levelsBy[DEFAULT_TRIGGER] || [];
      f.tx = f.txBy[DEFAULT_TRIGGER] || f.tx;
      next.flows[process] = f;
      return next;
    });
  const patchLevel = (i, patch) => patchFlow((f) => Object.assign(f.levels[i], patch));
  const patchAct = (i, act, on) => patchFlow((f) => { f.levels[i].acts[act] = on; });
  const patchRole = (i, patch) =>
    setDraft((d) => {
      const next = clone(d);
      Object.assign(next.roles[i], patch);
      return next;
    });

  const peopleFor = (label) => {
    const key = roles.find((r) => r.label === label)?.key;
    return key ? (access.people || []).filter((p) => roleKeyOf(p, access, roles) === key) : [];
  };

  const validateLevels = (list) => {
    for (let i = 0; i < list.length; i += 1) {
      const v = list[i];
      const at = `${activeTrigger} level ${i + 1}`;
      if (!v.label.trim()) return `${at}: add a level name`;
      if (v.who === "role" && access && !roleNames.includes(v.role)) return `${at}: pick a role`;
      if (v.who === "role" && access && !peopleFor(v.role).some((p) => EMAIL_RE.test(p.email || ""))) return `${at}: no one with this role has an email`;
      if (v.who !== "role" && (!v.name.trim() || !EMAIL_RE.test(v.email))) return `${at}: add the person and a valid email`;
      if (v.th && !(+v.val > 0)) return `${at}: enter the threshold value`;
      if (!v.acts.approve && !v.acts.reject) return `${at}: allow at least Approve or Reject`;
    }
    return "";
  };

  // Writes the ordered list of levels to the Approval_Matrix table (add / update / delete in one call).
  // The page changes only after the table accepted it. Returns true when saved.
  const persist = async (list, what) => {
    if (!access) { setError("Roles are still loading."); return false; }
    const bad = validateLevels(list);
    if (bad) { setError(bad); return false; }
    const next = list.map((v) => ({ ...clone(v), people: v.who === "role" ? peopleFor(v.role).map((p) => ({ name: p.name, email: p.email })) : [] }));
    const payload = next.map((v) => ({
      rowId: v.rowId, label: v.label, who: v.who, role: v.role, name: v.name, email: v.email,
      emails: v.who === "role" ? v.people.map((p) => p.email).filter(Boolean) : [v.email],
      th: v.th, on: v.on, type: v.type, val: v.val, acts: v.acts,
    }));
    setBusy(true);
    setError("");
    try {
      const response = await catalystFetch(matrixUrl(), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trigger: activeTrigger, levels: payload }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.success === false) throw new Error(body?.message || `HTTP ${response.status}`);
      next.forEach((v, i) => { v.rowId = body?.rowIds?.[i] || v.rowId; });
      const entry = { at: stamp(), by: actor, what };
      const apply = (m) => {
        const n = clone(m);
        const by = { ...(n.flows[process]?.levelsBy || { [DEFAULT_TRIGGER]: n.flows[process]?.levels || [] }), [activeTrigger]: clone(next) };
        n.flows[process] = { ...(n.flows[process] || defaultFlow()), trigger: "send", levelsBy: by, levels: by[DEFAULT_TRIGGER] || [] };
        n.log = [...(n.log || []), entry].slice(-100);
        return n;
      };
      const savedNext = apply(saved);
      writeStore(STORE_KEYS.matrix, savedNext); // the Send for approval dialog reads this copy
      setSaved(savedNext);
      setDraft((d) => apply(d));
      return true;
    } catch (e) {
      setError(`Not saved: ${e.message}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Level actions: each one writes to the table at once.
  const finishLevel = async (i) => {
    const v = levels[i];
    if (await persist(levels, `${v.rowId ? "Updated" : "Added"} level "${v.label}" (${activeTrigger})`)) setEditing("");
  };
  const moveLevel = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= levels.length) return;
    const list = [...levels];
    [list[i], list[j]] = [list[j], list[i]];
    persist(list, `Moved level "${levels[i].label}" ${d < 0 ? "up" : "down"} (${activeTrigger})`);
  };
  const removeLevel = async (i) => {
    const v = levels[i];
    if (!v.rowId) { // never saved: nothing in the table to delete
      patchFlow((f) => { f.levels.splice(i, 1); });
      setEditing("");
      return;
    }
    if (!window.confirm(`Remove level "${v.label}"?`)) return;
    if (await persist(levels.filter((_, k) => k !== i), `Removed level "${v.label}" (${activeTrigger})`)) setEditing("");
  };
  // Triggers other than Tech-ED: the role names from Access that are not a tab yet.
  const triggerChoices = roleNames.filter((r) => !triggers.some((t) => sameTrigger(t, r)));
  const addTrigger = () => {
    if (!pick) return;
    const add = (m) => {
      const n = clone(m);
      const f = n.flows[process] || defaultFlow();
      f.levelsBy = { ...(f.levelsBy || { [DEFAULT_TRIGGER]: f.levels || [] }), [pick]: [] };
      n.flows[process] = f;
      return n;
    };
    setSaved((m) => add(m)); // an empty trigger is not a change to save
    setDraft((d) => add(d));
    setActiveTrigger(pick);
    setAdding(false);
    setPick("");
  };
  const removeTrigger = async () => {
    if (isDefaultTrigger) return;
    const count = levels.length;
    if (!window.confirm(`Remove the "${activeTrigger}" trigger${count ? ` and its ${count} approval level${count === 1 ? "" : "s"}` : ""}?`)) return;
    if (count && !(await persist([], `Removed trigger "${activeTrigger}"`))) return;
    const drop = (m) => {
      const n = clone(m);
      const f = n.flows[process];
      delete f.levelsBy[activeTrigger];
      if (f.txBy) delete f.txBy[activeTrigger];
      return n;
    };
    setSaved((m) => drop(m));
    setDraft((d) => drop(d));
    setActiveTrigger(DEFAULT_TRIGGER);
    setEditing("");
  };
  const addLevel = () => patchFlow((f) => { const level = makeLevel("", ""); f.levels.push(level); setEditing(level.id); });

  // Save / Discard now cover only what is not in the table (the Blueprint tick-boxes).
  const save = () => {
    const next = clone(draft);
    next.flows[process].trigger = "send";
    const was = saved.flows[process]?.txBy || {};
    const now = next.flows[process]?.txBy || {};
    Object.keys(now).forEach((t) => {
      const before = was[t] ?? (sameTrigger(t, DEFAULT_TRIGGER) ? saved.flows[process]?.tx : TX_DEFAULT);
      if (JSON.stringify(now[t]) !== JSON.stringify(before)) {
        next.log = [...(next.log || []), { at: stamp(), by: actor, what: `Updated ${t} Blueprint settings` }].slice(-100);
      }
    });
    writeStore(STORE_KEYS.matrix, next);
    setSaved(next);
    setDraft(clone(next));
    setError("");
  };

  const discard = () => {
    setDraft(clone(saved));
    setEditing("");
    setError("");
  };

  const audit = (saved.log || []).slice().reverse(); // newest first, for the Audit panel
  // "Updated level "Global HR" (Location HR)" -> text + trigger. Entries saved before triggers existed
  // have no "(...)" and belong to the default Tech-ED trigger.
  const auditParts = (what) => {
    const text = String(what || "");
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(text);
    if (m) return { text: m[1], trigger: m[2] };
    if (/\blevel\b/i.test(text)) return { text, trigger: DEFAULT_TRIGGER };
    return { text, trigger: "" };
  };
  const whoTitle = (name) => titleCase(String(name || "")).replace(/\bHr\b/g, "HR");

  return (
    <div className="emx-work p-1" style={{ fontFamily: 'Inter, "Segoe UI", Arial, sans-serif' }}>
    <div className="emx-main space-y-4" style={{ overflowY: "auto", ...(auditOpen ? {} : { paddingRight: 36 }) }}>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className="relative flex items-center gap-2"
          onMouseEnter={() => setInfoOpen(true)}
          onMouseLeave={() => setInfoOpen(false)}
        >
          <h3 className="text-base font-bold text-[#12304F]">Exceptional Process</h3>
          <button
            type="button"
            aria-label="How the approval matrix works"
            aria-expanded={infoOpen}
            onClick={() => setInfoOpen((open) => !open)}
            onFocus={() => setInfoOpen(true)}
            onBlur={() => setInfoOpen(false)}
            className="flex size-5 items-center justify-center rounded-full text-slate-500 hover:text-[#12304F]"
          >
            <Info size={16} />
          </button>
          {infoOpen && (
            <div role="tooltip" className="absolute left-0 top-full z-50 mt-1 w-[420px] max-w-[90vw] rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-600 shadow-lg">
              Levels run top to bottom. A request goes to every level whose threshold applies; each approver is emailed when it reaches them.
              Approve moves it to the next level · Send back returns it to the {activeTrigger}, who resends to the same approver · Reject ends it.
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-[#12304F]">Triggers:</span>
          {triggers.map((t) => (
            <button
              key={t}
              type="button"
              disabled={busy || !!editing}
              onClick={() => setActiveTrigger(t)}
              className={`rounded-md border px-3 py-1.5 text-xs font-bold disabled:opacity-60 ${sameTrigger(t, activeTrigger) ? "border-[#12304F] bg-[#12304F] text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!readOnly && !adding && (
            <button type="button" disabled={busy || !!editing} onClick={() => setAdding(true)} className="rounded-md border border-dashed border-slate-400 px-3 py-1.5 text-xs font-bold text-[#12304F] hover:bg-slate-50 disabled:opacity-50">
              + Add Trigger
            </button>
          )}
          {!readOnly && adding && (
            <span className="flex items-center gap-1.5">
              <select className={`${inputCls} h-8 w-44 text-xs`} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Select a trigger</option>
                {triggerChoices.map((r) => <option key={r}>{r}</option>)}
              </select>
              <button type="button" disabled={!pick} onClick={addTrigger} className="h-8 rounded-md bg-[#12304F] px-3 text-xs font-bold text-white disabled:opacity-50">Add</button>
              <button type="button" onClick={() => { setAdding(false); setPick(""); }} className="h-8 rounded-md border border-slate-300 px-3 text-xs font-bold text-slate-600">Cancel</button>
            </span>
          )}
          {!readOnly && !isDefaultTrigger && !adding && (
            <button type="button" disabled={busy || !!editing} onClick={removeTrigger} className="rounded-md border border-red-300 px-2.5 py-1.5 text-xs font-bold text-red-600 disabled:opacity-50" aria-label={`Remove trigger ${activeTrigger}`}>
              Remove Trigger
            </button>
          )}
        </div>
      </div>

      {viewOnly && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          View only. Only HR can change this.
        </div>
      )}
      {!viewOnly && loadError && !tableReady && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{loadError}</div>
      )}

      {/* Levels */}
      <div className="shrink-0 overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[1000px] border-collapse text-sm">
          <thead className="bg-slate-50">
            <tr>
              {["#", "Level", "Approver", "Who / Email", "Threshold", "Actions Allowed", ""].map((h) => <th key={h} className={thCls}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {levels.map((v, i) => (
              <tr key={v.id} className="border-t border-slate-100 align-top">
                <td className="px-3 py-3">
                  <span className="inline-flex size-7 items-center justify-center rounded-full bg-[#12304F] text-xs font-bold text-white">{i + 1}</span>
                </td>
                <td className="px-3 py-3">
                  <input className={`${inputCls} w-32`} value={v.label} placeholder="e.g. HR" disabled={readOnly || editing !== v.id} onChange={(e) => patchLevel(i, { label: e.target.value })} />
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <Seg value={v.who} disabled={readOnly || editing !== v.id} options={[["role", "Role"], ["named", "Named"]]} onChange={(w) => patchLevel(i, { who: w })} />
                    {v.who === "role" ? (
                      <select className={`${inputCls} w-44`} value={v.role} disabled={readOnly || editing !== v.id} onChange={(e) => patchLevel(i, { role: e.target.value })}>
                        <option value="">Pick a role</option>
                        {roleNames.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    ) : (
                      <input className={`${inputCls} w-40`} value={v.name} placeholder="Name" disabled={readOnly || editing !== v.id} onChange={(e) => patchLevel(i, { name: e.target.value })} />
                    )}
                  </div>
                </td>
                <td className="px-3 py-3">
                  {v.who === "role" ? (
                    <span className={`block ${hint}`}>
                      {!access ? loadError || "Loading roles…" : !roleNames.includes(v.role) ? "Pick a role"
                        : !peopleFor(v.role).length ? "No one has this role"
                        : peopleFor(v.role).map((p) => <span key={p.empId} className="block">→ {p.name} · {p.email || "no email"}</span>)}
                    </span>
                  ) : (
                    <input className={`${inputCls} w-56`} value={v.email} placeholder="approver@company.com" disabled={readOnly || editing !== v.id} onChange={(e) => patchLevel(i, { email: e.target.value })} />
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Seg value={v.th ? "y" : "n"} disabled={readOnly || editing !== v.id} options={[["n", "No"], ["y", "Yes"]]} onChange={(x) => patchLevel(i, { th: x === "y" })} />
                    {v.th ? (
                      <>
                        <select className={inputCls} value={v.on} disabled={readOnly || editing !== v.id} onChange={(e) => patchLevel(i, { on: e.target.value })}>
                          {TH_ON.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                        </select>
                        <span className={hint}>above</span>
                        <Seg value={v.type} disabled={readOnly || editing !== v.id} options={[["amt", "₹"], ["pct", "%"]]} onChange={(t) => patchLevel(i, { type: t })} />
                        <input
                          className={`${inputCls} w-28`}
                          disabled={readOnly || editing !== v.id}
                          value={v.type === "pct" ? (v.val || "") : (v.val ? inr(v.val) : "")}
                          onChange={(e) => patchLevel(i, { val: Number(e.target.value.replace(/[^0-9.]/g, "")) || 0 })}
                        />
                        <div className={`w-full ${hint}`}>
                          {thText(v)}
                          {v.type === "pct" && +v.val > 100 && <span className="text-red-600"> · Check: Over 100%</span>}
                        </div>
                      </>
                    ) : (
                      <span className={hint}>Every request</span>
                    )}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex flex-col gap-1">
                    {[["approve", "Approve"], ["reject", "Reject"], ["back", "Send back"], ["remove", "Remove"]].map(([k, label]) => (
                      <label key={k} className="flex items-center gap-1.5 text-xs">
                        <input type="checkbox" checked={!!v.acts[k]} disabled={readOnly || editing !== v.id} onChange={(e) => patchAct(i, k, e.target.checked)} />
                        {label}
                      </label>
                    ))}
                  </div>
                </td>
                <td className="px-3 py-3">
                  {!readOnly && (
                    <div className="flex gap-1">
                      <button type="button" className="size-7 rounded border border-slate-300 text-xs disabled:opacity-40" disabled={busy || !!editing || i === 0} onClick={() => moveLevel(i, -1)} aria-label="Move up">↑</button>
                      <button type="button" className="size-7 rounded border border-slate-300 text-xs disabled:opacity-40" disabled={busy || !!editing || i === levels.length - 1} onClick={() => moveLevel(i, 1)} aria-label="Move down">↓</button>
                      <button type="button" className="h-7 rounded border border-slate-300 px-2 text-xs font-bold disabled:opacity-40" disabled={busy || (!!editing && editing !== v.id)} onClick={() => (editing === v.id ? finishLevel(i) : setEditing(v.id))}>{editing === v.id ? (busy ? "Saving…" : "Done") : "Edit"}</button>
                      <button type="button" className="size-7 rounded-full border border-red-300 text-xs text-red-600 disabled:opacity-40" disabled={busy || (!!editing && editing !== v.id)} onClick={() => removeLevel(i)} aria-label="Remove level">✕</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {!levels.length && (
              <tr><td colSpan={7} className={`px-3 py-4 ${hint}`}>{!tableReady ? loadError || "Loading the Approval Matrix…"
                : isDefaultTrigger ? "No levels saved: requests follow the default chain Location HR → Finance Controller → HR."
                : `No levels for the ${activeTrigger} trigger yet. The trigger is saved with its first level.`}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <div className="flex items-center gap-3">
          <button type="button" disabled={busy || !!editing} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50 disabled:opacity-50" onClick={addLevel}>
            + Add Level
          </button>
          <InfoTip label="When levels are saved">Levels Are Saved to the Approval Matrix Table as Soon as You Click Done, Remove or Move One.</InfoTip>
        </div>
      )}

      {/* Blueprint: what each action asks for and does */}
      <div className="flex items-center gap-3 pt-2">
        <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50" onClick={() => setShowBlueprint((s) => !s)}>
          {showBlueprint ? "Hide Blueprint" : "Show Blueprint"}
        </button>
        <InfoTip label="About the Blueprint">How a Request Moves, and What Each Action Asks For.</InfoTip>
        {!readOnly && (
          <div className="ml-auto flex items-center gap-2">
            {error && <span className="mr-2 text-sm text-red-600">{error}</span>}
            {(dirty || editing) && (
              <>
                <button type="button" onClick={discard} className="rounded-md border border-slate-300 px-4 py-1.5 text-sm font-semibold text-[#12304F]">Discard Changes</button>
                <button type="button" disabled={!dirty || !!editing || busy} onClick={save} className="rounded-md bg-[#14A3A3] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50">Save</button>
              </>
            )}
          </div>
        )}
      </div>
      {showBlueprint && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Object.entries(blueprint).map(([k, t]) => (
            <div key={k} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 text-sm font-bold text-[#12304F]">{TX_NAMES[k]}</div>
              <div className={hint}>Who: {t.who}</div>
              <div className="mt-2 text-xs font-bold text-slate-600">Must Enter</div>
              {t.during.map(([f, label]) => (
                <label key={f} className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" disabled={readOnly} checked={!!tx[k]?.[f]} onChange={(e) => patchFlow((fl) => { fl.tx[k][f] = e.target.checked; })} />
                  {label}
                </label>
              ))}
              <div className="mt-2 text-xs font-bold text-slate-600">After · Status Becomes: <span className="font-normal">{t.to}</span></div>
              {t.after.map(([f, label, lock]) => (
                <label key={f} className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" disabled={readOnly || lock} checked={lock ? true : !!tx[k]?.[f]} onChange={(e) => patchFlow((fl) => { fl.tx[k][f] = e.target.checked; })} />
                  {label}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Manual Roles list, commented out for now: roles and people now come from Access.
      <div className="pt-2">
        <h4 className="text-sm font-bold text-[#12304F]">
          Roles <span className={`font-normal ${hint}`}>· who each role is. Shared by every process. Comp. Manager and Appraiser Tech-ED come from each employee’s row.</span>
        </h4>
        <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead className="bg-slate-50"><tr>{["Role", "Person", "Email", ""].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody>
              {draft.roles.map((r, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="px-3 py-2"><input className={`${inputCls} w-full`} value={r.role} placeholder="e.g. HR Partner" disabled={readOnly} onChange={(e) => patchRole(i, { role: e.target.value })} /></td>
                  <td className="px-3 py-2"><input className={`${inputCls} w-full`} value={r.name} placeholder="Name" disabled={readOnly} onChange={(e) => patchRole(i, { name: e.target.value })} /></td>
                  <td className="px-3 py-2"><input className={`${inputCls} w-full`} value={r.email} placeholder="person@company.com" disabled={readOnly} onChange={(e) => patchRole(i, { email: e.target.value })} /></td>
                  <td className="px-3 py-2">
                    {!readOnly && <button type="button" className="size-7 rounded-full border border-red-300 text-xs text-red-600" onClick={() => setDraft((d) => { const n = clone(d); n.roles.splice(i, 1); return n; })} aria-label="Remove role">✕</button>}
                  </td>
                </tr>
              ))}
              {ROW_ROLES.map((r) => (
                <tr key={r} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-bold text-[#12304F]">{r}</td>
                  <td className={`px-3 py-2 ${hint}`} colSpan={3}>From each employee’s row on the Appraisal Sheet</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!readOnly && (
          <button type="button" className="mt-2 rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50" onClick={() => setDraft((d) => { const n = clone(d); n.roles.push({ role: "", name: "", email: "" }); return n; })}>
            + Add Role
          </button>
        )}
      </div>
      */}

    </div>

    {auditOpen && (
      <aside className="emx-panel" style={{ alignSelf: "flex-start", position: "sticky", top: 0, maxHeight: "calc(100vh - 190px)" }}>
        <div className="emx-ph" style={{ borderBottom: "1px solid #E5E7EB", padding: "12px 14px" }}>
          <div
            className="relative flex items-center gap-1.5"
            onMouseEnter={() => setAuditInfo(true)}
            onMouseLeave={() => setAuditInfo(false)}
          >
            <b style={{ fontSize: 15 }}>Audit</b>
            <button
              type="button"
              aria-label="About the audit"
              aria-expanded={auditInfo}
              onClick={() => setAuditInfo((open) => !open)}
              onFocus={() => setAuditInfo(true)}
              onBlur={() => setAuditInfo(false)}
              style={{ display: "flex", alignItems: "center" }}
            >
              <Info size={15} />
            </button>
            {auditInfo && (
              <div role="tooltip" className="absolute left-0 top-full z-50 mt-1 w-[230px] rounded-lg border border-slate-200 bg-white p-2.5 text-xs font-medium leading-relaxed text-slate-600 shadow-lg">
                Every change to the approval levels and Blueprint settings: who made it and when.
              </div>
            )}
          </div>
          <button type="button" onClick={() => setAuditOpen(false)} aria-label="Fold the panel" title="Fold the panel">✕</button>
        </div>
        <div className="emx-pbody">
          {audit.length ? audit.map((x, i) => {
            const part = auditParts(x.what);
            return (
              <div className="emx-aud" key={i}>
                <div className="a1">{part.text}</div>
                {part.trigger ? <div className="a2">Trigger: <b style={{ color: "#102A43" }}>{part.trigger}</b></div> : null}
                <div className="a2">{whoTitle(x.by)} · {x.at}</div>
              </div>
            );
          }) : <div className="emx-note">No entries to show here.</div>}
        </div>
      </aside>
    )}
    {!auditOpen && (
      <button type="button" className="emx-panel-tab" onClick={() => setAuditOpen(true)} title="Open the audit" aria-label="Open the audit">
        Audit ›
      </button>
    )}
    </div>
  );
}

export default ExceptionalApprovalMatrixPage;