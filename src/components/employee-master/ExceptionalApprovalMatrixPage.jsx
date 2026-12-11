import { useEffect, useState } from "react";
import { catalystFetch, catalystFunctionUrl } from "@/lib/catalyst-api";
import { getAdminState } from "@/lib/access-admin-api";
import {
  EMAIL_RE, ROW_ROLES, STORE_KEYS, TH_ON, TRIGGERS, TX_NAMES,
  clone, defaultFlow, loadMatrix, makeLevel, readStore, requestTypeNames, stamp, writeStore,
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

const TX_FIELDS = {
  send: { who: "Tech-ED", during: [["eff", "Effective date"], ["just", "Justification"]], to: "With the first level that applies", after: [["emailNext", "Email the next approver"], ["reserve", "Reserve the Delta from the Exceptional budget"]] },
  resend: { who: "Tech-ED", during: [["eff", "Effective date"], ["just", "Justification"]], to: "With the level that sent it back", after: [["emailNext", "Email the next approver"]] },
  approve: { who: "The approver at the level", during: [["remark", "Remark"]], to: "With the next level, or Approved after the last", after: [["emailNext", "Email the next approver"], ["emailTE", "Email the Tech-ED"]] },
  back: { who: "The approver at the level", during: [["remark", "Remark"]], to: "Sent back (to the Tech-ED)", after: [["emailTE", "Email the Tech-ED"]] },
  reject: { who: "The approver at the level", during: [["reason", "Reason"]], to: "Rejected (end)", after: [["emailTE", "Email the Tech-ED"], ["release", "Release the reserved budget", true]] },
  withdraw: { who: "Tech-ED", during: [["reason", "Reason"]], to: "Withdrawn (end)", after: [["emailNext", "Email the next approver"], ["release", "Release the reserved budget", true]] },
};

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

export function ExceptionalApprovalMatrixPage({ readOnly = false, actor = "HR" }) {
  const [saved, setSaved] = useState(loadMatrix);
  const [draft, setDraft] = useState(() => clone(loadMatrix()));
  const processes = ["Counter Offer"];
  const process = processes[0];
  const [editing, setEditing] = useState(""); // id of the one unfrozen level
  const [access, setAccess] = useState(null); // roles and people from Access
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    getAdminState().then(setAccess).catch((e) => setLoadError(e.message));
  }, []);
  const [showBlueprint, setShowBlueprint] = useState(false);
  const [error, setError] = useState("");

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const flow = draft.flows[process] || defaultFlow();
  const levels = flow.levels;
  const roles = (access?.roles || []).filter((r) => !r.retired);
  const roleNames = roles.map((r) => r.label);

  const patchFlow = (fn) =>
    setDraft((d) => {
      const next = clone(d);
      const f = next.flows[process] || defaultFlow();
      fn(f);
      next.flows[process] = f;
      return next;
    });
  const patchLevel = (i, patch) => patchFlow((f) => Object.assign(f.levels[i], patch));
  const patchAct = (i, act, on) => patchFlow((f) => { f.levels[i].acts[act] = on; });
  const move = (i, d) =>
    patchFlow((f) => {
      const j = i + d;
      if (j < 0 || j >= f.levels.length) return;
      [f.levels[i], f.levels[j]] = [f.levels[j], f.levels[i]];
    });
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

  const validate = () => {
    for (const [name, f] of Object.entries(draft.flows)) {
      for (let i = 0; i < f.levels.length; i += 1) {
        const v = f.levels[i];
        const at = `${name} level ${i + 1}`;
        if (!v.label.trim()) return `${at}: add a level name`;
        if (v.who === "role" && access && !roleNames.includes(v.role)) return `${at}: pick a role`;
        if (v.who !== "role" && (!v.name.trim() || !EMAIL_RE.test(v.email))) return `${at}: add the person and a valid email`;
        if (v.th && !(+v.val > 0)) return `${at}: enter the threshold value`;
        if (!v.acts.approve && !v.acts.reject) return `${at}: allow at least Approve or Reject`;
      }
    }
    return "";
  };

  const save = async () => {
    const bad = access ? validate() : "Roles are still loading.";
    setError(bad);
    if (bad) return;
    const next = clone(draft);
    Object.values(next.flows).forEach((f) => {
      f.trigger = "send";
      if (access) f.levels.forEach((v) => {
        v.people = v.who === "role" ? peopleFor(v.role).map((p) => ({ name: p.name, email: p.email })) : [];
      });
    });
    setEditing("");
    const changed = Object.keys(next.flows).filter((k) => JSON.stringify(next.flows[k]) !== JSON.stringify(saved.flows[k]));
    const log = [...(next.log || [])];
    if (JSON.stringify(next.roles) !== JSON.stringify(saved.roles)) {
      log.push({ at: stamp(), by: actor, what: `Updated roles: ${next.roles.map((r) => `${r.role} = ${r.name}`).join(", ")}` });
    }
    if (changed.length) {
      log.push({ at: stamp(), by: actor, what: `Saved ${changed.map((k) => `${k} (${next.flows[k].levels.map((v) => v.label).join(", ")})`).join("; ")}` });
    }
    next.log = log.slice(-100);
    const matrix = next.flows["Counter Offer"].levels.map((v) => ({
      label: v.label, th: v.th, type: v.type, val: v.val, acts: v.acts,
      emails: v.who === "role" ? v.people.map((p) => p.email) : [v.email],
    }));
    try {
      const response = await catalystFetch(new URL(catalystFunctionUrl("statusapi")), {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ matrix }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.message || `HTTP ${response.status}`);
    } catch (e) {
      return setError(`Not saved: ${e.message}`);
    }
    writeStore(STORE_KEYS.matrix, next);
    setSaved(next);
    setDraft(clone(next));
  };

  const discard = () => {
    setDraft(clone(saved));
    setError("");
  };

  const last = (saved.log || []).slice(-1)[0];

  return (
    <div className="space-y-4 p-1 font-sans">
      <div className="flex flex-wrap items-center gap-4">
        <h3 className="text-base font-bold text-[#12304F]">Approval Matrix · Blueprint</h3>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          Process
          <select className={inputCls} value={process} onChange={() => {}}>
            {processes.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          Starts
          <select
            className={inputCls}
            disabled={readOnly}
            value="send"
            onChange={(e) => patchFlow((f) => { f.trigger = e.target.value; })}
          >
            {Object.entries(TRIGGERS).filter(([k]) => k === "send").map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        {last && <span className={`ml-auto ${hint}`}>Last changed by {last.by} · {last.at}</span>}
      </div>

      {readOnly && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          View only. Only HR can change this.
        </div>
      )}
      <p className={hint}>
        Levels run top to bottom. A request goes to every level whose threshold applies; each approver is emailed when it reaches them.
        Approve moves it to the next level · Send back returns it to the Tech-ED, who resends to the same approver · Reject ends it.
      </p>

      {/* Levels */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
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
                    {[["approve", "Approve"], ["reject", "Reject"], ["back", "Send back"]].map(([k, label]) => (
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
                      <button type="button" className="size-7 rounded border border-slate-300 text-xs disabled:opacity-40" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                      <button type="button" className="size-7 rounded border border-slate-300 text-xs disabled:opacity-40" disabled={i === levels.length - 1} onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                      <button type="button" className="h-7 rounded border border-slate-300 px-2 text-xs font-bold" onClick={() => setEditing(editing === v.id ? "" : v.id)}>{editing === v.id ? "Done" : "Edit"}</button>
                      <button type="button" className="size-7 rounded-full border border-red-300 text-xs text-red-600" onClick={() => patchFlow((f) => { f.levels.splice(i, 1); })} aria-label="Remove level">✕</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {!levels.length && (
              <tr><td colSpan={7} className={`px-3 py-4 ${hint}`}>No levels: requests of this process are approved automatically.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50" onClick={() => patchFlow((f) => { const level = makeLevel("", ""); f.levels.push(level); setEditing(level.id); })}>
          + Add Level
        </button>
      )}

      {/* Blueprint: what each action asks for and does */}
      <div className="flex items-center gap-3 pt-2">
        <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold text-[#12304F] hover:bg-slate-50" onClick={() => setShowBlueprint((s) => !s)}>
          {showBlueprint ? "Hide Blueprint" : "Show Blueprint"}
        </button>
        <span className={hint}>· how a request moves, and what each action asks for.</span>
      </div>
      {showBlueprint && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Object.entries(TX_FIELDS).map(([k, t]) => (
            <div key={k} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 text-sm font-bold text-[#12304F]">{TX_NAMES[k]}</div>
              <div className={hint}>Who: {t.who}</div>
              <div className="mt-2 text-xs font-bold text-slate-600">Must Enter</div>
              {t.during.map(([f, label]) => (
                <label key={f} className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" disabled={readOnly} checked={!!flow.tx?.[k]?.[f]} onChange={(e) => patchFlow((fl) => { fl.tx[k][f] = e.target.checked; })} />
                  {label}
                </label>
              ))}
              <div className="mt-2 text-xs font-bold text-slate-600">After · Status Becomes: <span className="font-normal">{t.to}</span></div>
              {t.after.map(([f, label, lock]) => (
                <label key={f} className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" disabled={readOnly || lock} checked={lock ? true : !!flow.tx?.[k]?.[f]} onChange={(e) => patchFlow((fl) => { fl.tx[k][f] = e.target.checked; })} />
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

      <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
        <summary className="cursor-pointer font-bold text-[#12304F]">Change Log · {(saved.log || []).length}</summary>
        {(saved.log || []).slice().reverse().map((x, i) => (
          <div key={i} className="py-0.5"><b>{x.at}</b> · {x.by} · {x.what}</div>
        ))}
      </details>

      {!readOnly && (
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
          {error && <span className="mr-auto text-sm text-red-600">{error}</span>}
          <button type="button" disabled={!dirty} onClick={discard} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-[#12304F] disabled:opacity-50">Discard Changes</button>
          <button type="button" disabled={!dirty} onClick={save} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save</button>
        </div>
      )}
    </div>
  );
}

export default ExceptionalApprovalMatrixPage;