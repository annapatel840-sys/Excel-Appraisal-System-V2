import { memo, useEffect, useRef } from "react";

import { useViewAs } from "@/lib/view-as-store";
import { mountPf } from "./pf/mountPf";

import "./pf/pf.css";

/* The "Dashboard" tab, replaced by the approved Home mock (v125, "Review checks").
   The mock's markup, styles and script live in ./pf (see pf/README.md) and run
   inside this one container, so nothing leaks into the other screens.

   This step is the screen only: it still shows the mock's sample people. Reading
   the real Appraisal rows comes next. What is already live: the screen follows the
   app's "View as" role. */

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
  const role = ROLE_LABEL[effectiveId] || "HR";
  const roleRef = useRef(role);
  roleRef.current = role;

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    api.current = mountPf(el);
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
  }, []);

  useEffect(() => {
    api.current?.setRole(role);
  }, [role]);

  return <div className="pfx" ref={host} dangerouslySetInnerHTML={{ __html: SHELL }} />;
}

export const DashboardPf = memo(DashboardPfInner);