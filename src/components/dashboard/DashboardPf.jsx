import { memo, useEffect, useMemo, useRef } from "react";

import { useViewAs } from "@/lib/view-as-store";
import { useCurrentCycleName } from "@/lib/current-cycle";
import { cycleKeyOf } from "@/lib/dashboard-overview";
import { toPfPeople } from "@/lib/dashboard-people";
import { useCompareCycles, usePreviousCycleData } from "@/lib/overview-compare";
import { useScopedRows } from "./useScopedRows";
import { mountPf } from "./pf/mountPf";

import "./pf/pf.css";

/* The "Dashboard" tab, replaced by the approved Home mock (v125, "Review checks").
   The mock's markup, styles and script live in ./pf (see pf/README.md) and run
   inside this one container, so nothing leaks into the other screens.

   The people are the real Appraisal rows (same scope as the other Dashboard tabs:
   Active + Eligible, selected location, signed-in / "View as" login). Previous
   cycles come from each person's own history; a cycle with no record counts as 0.
   The sample people are used only when there are no real rows. */

const SHELL = `
<div id="tip"></div>
<select id="viewAs" hidden aria-hidden="true"></select><span id="roleBadge" hidden></span>
<div class="gutter" id="gut"><div class="pane main"><div class="body" id="home"></div></div>
  <aside class="rp" id="side" hidden aria-label="Right panel">
    <div class="rp-grip" id="rpGrip" title="Drag to resize"></div>
    <div class="rp-head"><div class="rp-who" id="rpWho"></div><button class="rp-ic" id="rpExpand" type="button" title="Expand">⤢</button><button class="rp-ic" id="sideX" type="button" title="Close" aria-label="Close panel">✕</button></div>
    <div class="rp-tabs" id="rpTabs"></div>
    <div class="rp-body" id="rpBody"></div>
  </aside>
</div>
<button class="flap" id="panelBtn" type="button" aria-label="Open panel">Quick check ›</button>
<div class="toast" id="toast"></div>`;

const ROLE_LABEL = { hr: "HR", teched: "Tech ED", compmanager: "Comp Manager" };

function DashboardPfInner() {
  const host = useRef(null);
  const api = useRef(null);
  const { effectiveId } = useViewAs();
  const { rows } = useScopedRows();
  const cycleName = useCurrentCycleName();
  const compareCycles = useCompareCycles();
  const prev = usePreviousCycleData(rows, true);
  const currentKey = cycleKeyOf(cycleName);
  const regCycles = useMemo(
    () => compareCycles.filter((c) => !c.exceptional && c.key !== currentKey),
    [compareCycles, currentKey],
  );
  const excCycles = useMemo(
    () => compareCycles.filter((c) => c.exceptional && c.key !== currentKey),
    [compareCycles, currentKey],
  );
  const loading = prev.loading;
  // Rebuilt once the history has been read (not on every batch), so the screen does not flicker.
  const people = useMemo(
    () => (loading ? null : toPfPeople(rows, { historyOf: prev.historyOf, regCycles, excCycles })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, regCycles, excCycles, loading],
  );
  const role = ROLE_LABEL[effectiveId] || "HR";
  const roleRef = useRef(role);
  roleRef.current = role;

  useEffect(() => {
    const el = host.current;
    if (!el || !people) return undefined;
    api.current = mountPf(el, { people: people.length ? people : undefined });
    api.current.setRole(roleRef.current);

    // The side panel is fixed to the window: keep it just under the tab row.
    const place = () => {
      const bar = document.querySelector(".dhx-tabrow");
      const top = bar ? Math.max(12, Math.round(bar.getBoundingClientRect().bottom + 8)) : 116;
      el.style.setProperty("--pfx-rp-top", `${top}px`);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      api.current?.destroy();
      api.current = null;
    };
  }, [people]);

  useEffect(() => {
    api.current?.setRole(role);
  }, [role]);

  if (!people) {
    return (
      <div className="pfx" style={{ padding: 24 }}>
        Reading previous cycles… {prev.progress.done} of {prev.progress.total}
      </div>
    );
  }
  // A new key gives the engine a fresh container each time the people change.
  return <div className="pfx" key={`${people.length}-${currentKey}-${regCycles.length}`} ref={host} dangerouslySetInnerHTML={{ __html: SHELL }} />;
}

export const DashboardPf = memo(DashboardPfInner);