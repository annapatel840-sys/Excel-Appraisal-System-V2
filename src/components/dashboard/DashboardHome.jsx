import { useEffect, useRef, useState } from "react";

import { DashboardOverview } from "./DashboardOverview";
import { DashboardPf } from "./DashboardPf";
import { useScopedRows } from "./useScopedRows";
import { useSelectedLocation } from "@/lib/location-store";
import { warmPreviousCycleData } from "@/lib/overview-compare";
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

const tabFromUrl = () => {
  try {
    let t = new URLSearchParams(window.location.search).get("tab");
    if (t === "dashboard") t = "dashboard2"; // old links
    return TABS.some(([k]) => k === t) ? t : "overview";
  } catch {
    return "overview";
  }
};

export function DashboardHome() {
  const { rows, loading: rowsLoading } = useScopedRows();
  // The current cycle is already in the Appraisal store, so the Dashboard tab can open at once. While
  // the person looks at Overview we quietly read each person's previous cycles, so they are waiting
  // by the time Dashboard needs them. This lives here (not in a tab) so switching tabs never stops it.
  useEffect(() => {
    if (!rowsLoading && rows.length) warmPreviousCycleData(rows, { replace: true });
  }, [rows, rowsLoading]);
  const [tab, setTab] = useState(tabFromUrl);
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
      <div className="dhx-tabrow" ref={bar}>
        <div className="dhx-tabs" role="tablist">
          {TABS.map(([k, label]) => (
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
      ) : (
        <DashboardPf />
      )}
    </div>
  );
}