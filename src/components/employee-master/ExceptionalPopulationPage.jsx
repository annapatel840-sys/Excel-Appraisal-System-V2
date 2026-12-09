import { useMemo, useState } from "react";
import {
  DEFAULT_POPULATION, ID_ALIASES, MFIELDS, STORE_KEYS, clone, isInactive, pick, readStore, writeStore,
} from "./exceptionalConfigStore";

/*
 * HR Operations › Exceptional › Who is counted
 * Defines the "active population" every Dashboard comparison uses.
 * Fields and their values are read from the Employee Master records passed in.
 */

const inputCls = "h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50";
const hint = "text-xs text-slate-500";

const parseIds = (text) =>
  text.split(/[ ,;\n]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);

export function ExceptionalPopulationPage({ employees = [], readOnly = false }) {
  const [saved, setSaved] = useState(() => ({ ...DEFAULT_POPULATION, ...readStore(STORE_KEYS.population, {}) }));
  const [draft, setDraft] = useState(() => clone(saved));
  const [idsText, setIdsText] = useState(() => (saved.ids || []).join(", "));
  const [field, setField] = useState(MFIELDS[0][0]);

  const aliases = (key) => MFIELDS.find((f) => f[0] === key)[2];
  const active = useMemo(() => employees.filter((e) => !isInactive(e)), [employees]);
  const inactiveCount = employees.length - active.length;

  // value → number of active people, for the chosen field
  const values = useMemo(() => {
    const out = {};
    active.forEach((e) => {
      const v = pick(e, aliases(field));
      if (v) out[v] = (out[v] || 0) + 1;
    });
    return out;
  }, [active, field]);

  const excluded = draft.rules[field] || [];
  const toggle = (value, on) =>
    setDraft((d) => {
      const next = clone(d);
      const set = new Set(next.rules[field] || []);
      if (on) set.add(value); else set.delete(value);
      if (set.size) next.rules[field] = [...set]; else delete next.rules[field];
      return next;
    });

  const draftState = { ...draft, ids: parseIds(idsText) };
  const dirty = JSON.stringify(draftState) !== JSON.stringify(saved);
  const label = (key) => MFIELDS.find((f) => f[0] === key)[1];

  const counted = useMemo(
    () =>
      active.filter((e) => {
        const id = pick(e, ID_ALIASES).toUpperCase();
        if (draftState.ids.includes(id)) return false;
        return !Object.entries(draft.rules).some(([f, vals]) => vals.includes(pick(e, aliases(f))));
      }).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, draft, idsText],
  );

  const save = () => {
    writeStore(STORE_KEYS.population, draftState);
    setSaved(clone(draftState));
    setDraft(clone(draftState));
  };
  const cancel = () => {
    setDraft(clone(saved));
    setIdsText((saved.ids || []).join(", "));
  };

  return (
    <div className="space-y-4 p-1">
      <div>
        <h3 className="text-base font-bold text-[#12304F]">Who is counted in the active population</h3>
        <p className={hint}>Used for every comparison on the Dashboard. The fields and their values come from the Employee Master.</p>
      </div>
      {readOnly && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          View only. Only HR can change these settings.
        </div>
      )}

      <label className="block text-sm font-semibold text-slate-600">
        Exclude by
        <select className={`${inputCls} ml-2`} value={field} onChange={(e) => setField(e.target.value)}>
          {MFIELDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
      </label>

      <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-slate-200 p-3">
        {Object.keys(values).sort().map((v) => (
          <label key={v} className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" disabled={readOnly} checked={excluded.includes(v)} onChange={(e) => toggle(v, e.target.checked)} />
            {v} <span className={hint}>· {values[v]} people</span>
          </label>
        ))}
        {!Object.keys(values).length && (
          <span className={hint}>
            {employees.length ? `No ${label(field)} values found on the Employee Master records.` : "The Employee Master has not loaded yet."}
          </span>
        )}
      </div>

      <div className="text-sm">
        <b className="text-[#12304F]">Excluded now</b>{" "}
        {Object.entries(draft.rules).flatMap(([f, vals]) => vals.map((v) => (
          <span key={`${f}|${v}`} className="mr-1.5 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {label(f)}: {v}
            {!readOnly && (
              <button
                type="button"
                aria-label={`Remove ${label(f)} ${v}`}
                onClick={() => setDraft((d) => {
                  const n = clone(d);
                  n.rules[f] = n.rules[f].filter((x) => x !== v);
                  if (!n.rules[f].length) delete n.rules[f];
                  return n;
                })}
              >✕</button>
            )}
          </span>
        )))}
        {!Object.keys(draft.rules).length && <span className={hint}>Nobody yet</span>}
      </div>

      <p className={hint}>Always excluded: Employee Status = Inactive, or Exit Date passed ({inactiveCount} people).</p>

      <label className="block text-sm font-semibold text-slate-600">
        Also exclude these employee IDs (comma separated)
        <textarea
          rows={2}
          disabled={readOnly}
          value={idsText}
          onChange={(e) => setIdsText(e.target.value)}
          placeholder="e.g. EMP104, EMP118"
          className="mt-1 block w-full max-w-xl rounded-md border border-slate-300 px-2.5 py-2 text-sm font-normal disabled:bg-slate-50"
        />
      </label>

      <p className="text-sm text-slate-700"><b>{counted}</b> of {active.length} active people would be counted.</p>

      {!readOnly && (
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" disabled={!dirty} onClick={cancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-[#12304F] disabled:opacity-50">Cancel</button>
          <button type="button" disabled={!dirty} onClick={save} className="rounded-md bg-[#14A3A3] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save</button>
        </div>
      )}
    </div>
  );
}

export default ExceptionalPopulationPage;
