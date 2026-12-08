import { useEffect, useRef, useState } from "react";

import { DashboardOverview } from "./DashboardOverview";
import { DashboardPf } from "./DashboardPf";
import { DASHBOARD_TAB_SCREENS, useAccess } from "@/lib/access-store";
import { useSelectedLocation } from "@/lib/location-store";
import { useCurrentCycleInfo } from "@/lib/current-cycle";
import { useSelectedCycleType } from "@/lib/cycle-type-store";
import { useCatalystUser } from "@/lib/catalyst-auth";
import { useAppraisal } from "@/lib/appraisal-store";
import { fetchMyNotes, saveMyNote, useIsTechEdLogin } from "@/lib/my-notes-api";

import "./overview.css";

/* The home screen: a tab row under the app header (Overview | Dashboard) with
   "My notes" on the right, like the Home mock. The chosen tab is kept
   in the address (?tab=dashboard) so a refresh stays on it, and the "Compare With"
   cycles picked on one tab carry over to the other. */

const TABS = [
  ["overview", "Overview"],
  ["dashboard2", "Dashboard"],
];
const NOTES_KEY = "home_notes";

// Which tab the URL asks for, limited to the tabs this login may open (Access → Screens →
// "Dashboard · Overview tab" / "Dashboard · Dashboard tab"). Falls back to the first allowed tab.
const tabFromUrl = (allowed) => {
  const first = allowed[0] || "overview";
  try {
    let t = new URLSearchParams(window.location.search).get("tab");
    if (t === "dashboard") t = "dashboard2"; // old links
    return allowed.includes(t) ? t : first;
  } catch {
    return first;
  }
};

export function DashboardHome() {
  // Earlier cycles are not read in the background: each tab reads them only when a "Compare" is ticked.
  const access = useAccess();
  const user = useCatalystUser();
  const { cycleStatus } = useAppraisal();
  const [cycleType] = useSelectedCycleType();
  const role = String(access.role || user?.role || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const showExceptionalAction = cycleType === "Exceptional" && String(cycleStatus || "").toLowerCase() === "active" && (role.includes("teched") || role.includes("hr"));
  // Browser tab: the cycle being shown (it used to be a fixed "FY 2025-26" whatever the cycle).
  const { name: cycleTitle } = useCurrentCycleInfo();
  useEffect(() => {
    if (cycleTitle) document.title = `Compensation Tool Management | ${cycleTitle}`;
  }, [cycleTitle]);
  const allowedKeys = TABS.map(([k]) => k).filter((k) => access.canScreen(DASHBOARD_TAB_SCREENS[k]));
  const [picked, setTab] = useState(() => tabFromUrl(allowedKeys));
  // If the picked tab is not allowed (access changed, or a link to a tab this role cannot open), show the first allowed one.
  const tab = allowedKeys.includes(picked) ? picked : allowedKeys[0] || null;
  const [cmp, setCmp] = useState([]); // compared cycle keys, shared by both tabs
  const [pop, setPop] = useState(null); // "notes" | null
  const readLocalNotes = () => {
    try { return window.localStorage.getItem(NOTES_KEY) || ""; } catch { return ""; }
  };
  // A Tech-Ed login keeps these notes in the account (LastEdit_MyNotes table),
  // per location; every other login keeps them in this browser as before.
  const techEd = useIsTechEdLogin();
  const [location] = useSelectedLocation();
  const [notes, setNotes] = useState(readLocalNotes);
  // "browser" | "loading" | "saving" | "saved" | "failed"
  const [noteState, setNoteState] = useState("browser");
  const noteTimer = useRef(null);
  const noteDirty = useRef(false);
  const latest = useRef({ notes: "", location: "" });
  latest.current = { notes, location };
  const bar = useRef(null);

  const pick = (k) => {
    setTab(k);
    try {
      const url = new URL(window.location.href);
      if (k === "overview") url.searchParams.delete("tab");
      else url.searchParams.set("tab", k);
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    } catch { /* address bar is optional */ }
  };

  // Close the notes pop-up on an outside click or Escape.
  useEffect(() => {
    if (!pop) return undefined;
    const close = (e) => { if (bar.current && !bar.current.contains(e.target)) setPop(null); };
    const esc = (e) => { if (e.key === "Escape") setPop(null); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [pop]);

  const sendNotes = async (text, forLocation) => {
    noteDirty.current = false;
    setNoteState("saving");
    try {
      await saveMyNote({ screen: "DASHBOARD", location: forLocation, text });
      if (!noteDirty.current) setNoteState("saved");
    } catch {
      setNoteState("failed"); // the browser copy is still there
    }
  };

  // Load this Tech-Ed's saved note for the selected location.
  useEffect(() => {
    if (!techEd) { setNoteState("browser"); return undefined; }
    let alive = true;
    setNoteState("loading");
    fetchMyNotes({ screen: "DASHBOARD", location })
      .then((list) => {
        if (!alive) return;
        const saved = list[list.length - 1];
        if (saved) {
          setNotes(saved.text || "");
          setNoteState("saved");
          return;
        }
        // Nothing saved in the account yet: keep what this browser had and save it there.
        const local = readLocalNotes();
        setNotes(local);
        if (local.trim()) sendNotes(local, location);
        else setNoteState("saved");
      })
      .catch(() => {
        if (!alive) return;
        setNotes(readLocalNotes());
        setNoteState("failed");
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [techEd, location]);

  // Send a pending change when the screen is left.
  useEffect(() => () => {
    if (noteTimer.current) {
      clearTimeout(noteTimer.current);
      if (noteDirty.current) {
        saveMyNote({ screen: "DASHBOARD", location: latest.current.location, text: latest.current.notes }).catch(() => {});
      }
    }
  }, []);

  const saveNotes = (v) => {
    setNotes(v);
    try { window.localStorage.setItem(NOTES_KEY, v); } catch { /* optional */ }
    if (!techEd) return;
    noteDirty.current = true;
    setNoteState("saving");
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => { noteTimer.current = null; sendNotes(v, location); }, 800);
  };

  return (
    <div className="dhx">
      {showExceptionalAction ? (
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={() => { window.history.pushState({}, "", "/exceptional-requests?add=1"); window.dispatchEvent(new PopStateEvent("popstate")); }} className="rounded-md bg-[#17365d] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3E6FB8]">
            Add Employee
          </button>
        </div>
      ) : null}
      <div className="dhx-tabrow" ref={bar}>
        <div className="dhx-tabs" role="tablist">
          {TABS.filter(([k]) => allowedKeys.includes(k)).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`dhx-tab${tab === k ? " on" : ""}`}
              onClick={() => pick(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="dhx-right">
          <div className="dhx-wrap">
            <button type="button" className="dhx-btn" aria-expanded={pop === "notes"} onClick={() => setPop(pop === "notes" ? null : "notes")}>
              My Notes
            </button>
            {pop === "notes" ? (
              <div className="dhx-pop dhx-notes">
                <h4>My Notes</h4>
                <textarea
                  autoFocus
                  value={notes}
                  placeholder={noteState === "loading" ? "Loading your notes…" : "Write your notes here"}
                  disabled={noteState === "loading"}
                  onChange={(e) => saveNotes(e.target.value)}
                />
                <small>
                  {noteState === "browser" ? "Saved in this browser" : null}
                  {noteState === "loading" ? "Loading…" : null}
                  {noteState === "saving" ? "Saving…" : null}
                  {noteState === "saved" ? "Saved to your account" : null}
                  {noteState === "failed" ? "Could not reach your account. Kept in this browser." : null}
                </small>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {tab === "overview" ? (
        <DashboardOverview cmp={cmp} onCmpChange={setCmp} />
      ) : tab === "dashboard2" ? (
        <DashboardPf />
      ) : (
        <p className="p-6 text-sm text-muted-foreground">You do not have access to any Dashboard tab. Contact HR if you think this is wrong.</p>
      )}
    </div>
  );
}