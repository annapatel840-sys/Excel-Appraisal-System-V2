import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
// LOGO (kept for later): uncomment this import and the <img> below to bring the logo back.
// import logo from "@/assets/wissen-logo.png";

/**
 * Full-screen loading screen: a loading animation, a percentage bar and a wait message.
 *   open      show / hide
 *   progress  0-100 when the real progress is known; leave null and the bar
 *             climbs on its own (never past 95%) until the work finishes and
 *             `open` goes back to false.
 */
export function ProcessingOverlay({
  open,
  progress = null,
  message = "Please wait while this is under process",
}) {
  const [auto, setAuto] = useState(0);

  useEffect(() => {
    if (!open) {
      setAuto(0);
      return undefined;
    }
    const timer = setInterval(() => {
      setAuto((value) => value + (95 - value) * 0.05);
    }, 400);
    return () => clearInterval(timer);
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const known = typeof progress === "number" && Number.isFinite(progress);
  const pct = Math.max(0, Math.min(100, Math.round(known ? progress : auto)));

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={message}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        background: "rgba(255,255,255,0.94)",
        backdropFilter: "blur(2px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: 24,
        textAlign: "center",
      }}
    >
      {/* LOGO (kept for later): uncomment to show the logo again instead of the animation.
      <img src={logo} alt="Wissen" style={{ height: 56, width: "auto" }} />
      */}
      <style>{`
        @keyframes pov-spin { to { transform: rotate(360deg); } }
        @keyframes pov-spin-rev { to { transform: rotate(-360deg); } }
        @keyframes pov-pulse { 0%, 100% { transform: scale(0.7); opacity: 0.55; } 50% { transform: scale(1); opacity: 1; } }
        @media (prefers-reduced-motion: reduce) {
          .pov-ring, .pov-ring-inner, .pov-dot { animation-duration: 3s !important; }
        }
      `}</style>
      <div
        aria-hidden="true"
        style={{ position: "relative", width: 72, height: 72, display: "flex", alignItems: "center", justifyContent: "center" }}
      >
        <div
          className="pov-ring"
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            border: "5px solid #DBEAFE",
            borderTopColor: "#1D4ED8",
            animation: "pov-spin 0.9s linear infinite",
          }}
        />
        <div
          className="pov-ring-inner"
          style={{
            position: "absolute",
            inset: 12,
            borderRadius: "50%",
            border: "4px solid #E2E8F0",
            borderBottomColor: "#38BDF8",
            animation: "pov-spin-rev 1.3s linear infinite",
          }}
        />
        <div
          className="pov-dot"
          style={{ width: 12, height: 12, borderRadius: "50%", background: "#1D4ED8", animation: "pov-pulse 1.2s ease-in-out infinite" }}
        />
      </div>
      <div style={{ fontSize: 18, fontWeight: 700, color: "#0F172A", letterSpacing: 0.3 }}>Processing…</div>
      <div style={{ width: "min(360px, 80vw)" }}>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          style={{
            height: 10,
            borderRadius: 999,
            background: "#E2E8F0",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: pct + "%",
              height: "100%",
              borderRadius: 999,
              background: "#1D4ED8",
              transition: "width 0.4s ease",
            }}
          />
        </div>
        <div style={{ marginTop: 8, fontSize: 14, fontWeight: 700, color: "#0F172A" }}>
          {pct}%
        </div>
      </div>
      <div style={{ fontSize: 14, color: "#475569" }}>{message}</div>
    </div>,
    document.body,
  );
}

export default ProcessingOverlay;