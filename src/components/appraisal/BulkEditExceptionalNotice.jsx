/**
 * BulkEditExceptionalNotice.jsx
 *
 * Shown instead of the Bulk Edit screen while the Exceptional cycle type is selected.
 * Winter-night scene: dark blue sky, falling snow, white grassy ground with stones, and the
 * Wissen logo (with a red Santa cap) in the centre, "Bulk Edit Screen not available for the
 * exception cycle" underneath. Purely visual - no data, no fetch calls.
 */
import logoUrl from "@/assets/wissen-logo.png";

// Fixed (not random) so the scene is identical on every render.
const SNOW = Array.from({ length: 46 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 2 + ((i * 7) % 4),
  delay: -((i * 13) % 14),
  duration: 9 + ((i * 5) % 9),
  drift: ((i * 11) % 40) - 20,
  opacity: 0.45 + ((i * 3) % 5) / 10,
}));

const STARS = Array.from({ length: 38 }, (_, i) => ({
  left: (i * 53 + 7) % 100,
  top: (i * 29 + 3) % 52,
  size: 1 + ((i * 5) % 3),
  delay: -((i * 7) % 6),
}));

const STONES = [
  { left: "9%", bottom: "9%", w: 54, h: 30 },
  { left: "17%", bottom: "5%", w: 32, h: 20 },
  { left: "31%", bottom: "11%", w: 40, h: 24 },
  { left: "66%", bottom: "8%", w: 62, h: 34 },
  { left: "76%", bottom: "4%", w: 36, h: 22 },
  { left: "90%", bottom: "10%", w: 46, h: 26 },
];

const TUFTS = [4, 13, 23, 37, 45, 55, 62, 71, 82, 88, 96];

const CSS = `
.bex-wrap { position: relative; width: 100%; height: 100%; min-height: 440px; overflow: hidden; border-radius: 10px;
  background: linear-gradient(180deg, #050f24 0%, #0a1d3f 45%, #123463 100%); color: #fff; }
.bex-star { position: absolute; border-radius: 50%; background: #fff; animation: bex-twinkle 4s ease-in-out infinite; }
.bex-moon { position: absolute; top: 9%; right: 11%; width: 74px; height: 74px; border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #fffbe8 0%, #f4efd0 60%, #e2dcb4 100%);
  box-shadow: 0 0 40px 12px rgba(255, 250, 220, 0.25); }
.bex-flake { position: absolute; top: -10px; border-radius: 50%; background: #fff; animation-name: bex-fall; animation-timing-function: linear; animation-iteration-count: infinite; }
.bex-hills { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 42%; }
.bex-ground { position: absolute; left: 0; right: 0; bottom: 0; height: 17%; background: linear-gradient(180deg, #ffffff 0%, #eaf1fa 100%); }
.bex-tuft { position: absolute; bottom: 14.5%; width: 26px; height: 22px; }
.bex-stone { position: absolute; border-radius: 48% 52% 46% 54% / 62% 58% 42% 38%;
  background: radial-gradient(circle at 35% 30%, #aab3c0 0%, #7c8696 60%, #5d6676 100%); box-shadow: inset 0 -4px 6px rgba(0, 0, 0, 0.25); }
.bex-stone::after { content: ""; position: absolute; left: 14%; top: -14%; width: 72%; height: 38%; border-radius: 50%; background: #fff; }
.bex-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; padding: 0 20px 6%; text-align: center; }
.bex-logo { position: relative; width: min(380px, 78vw); }
.bex-logo img { display: block; width: 100%; height: auto; filter: brightness(0) invert(1) drop-shadow(0 0 10px rgba(180, 210, 255, 0.45)); }
.bex-cap { position: absolute; right: -2%; top: -46%; width: 17%; min-width: 52px; transform: rotate(10deg); filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35)); }
.bex-title { margin: 0; font-size: clamp(16px, 2.2vw, 24px); font-weight: 600; letter-spacing: 0.01em; color: #fff; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.45); }
@keyframes bex-fall { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(var(--bex-drift, 0px), 105vh, 0); } }
@keyframes bex-twinkle { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .bex-flake, .bex-star { animation: none; } }
`;

export default function BulkEditExceptionalNotice() {
  return (
    <div className="bex-wrap" role="status">
      <style>{CSS}</style>

      {STARS.map((star, i) => (
        <span
          key={"s" + i}
          className="bex-star"
          style={{ left: star.left + "%", top: star.top + "%", width: star.size, height: star.size, animationDelay: star.delay + "s" }}
        />
      ))}
      <div className="bex-moon" />

      {/* Snowy hills behind the ground */}
      <svg className="bex-hills" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 150 C150 60 300 70 450 130 C600 190 720 80 880 90 C1020 98 1110 140 1200 110 L1200 300 L0 300 Z" fill="#c9d9ee" />
        <path d="M0 200 C160 140 320 150 500 190 C660 226 800 150 960 160 C1080 168 1150 190 1200 180 L1200 300 L0 300 Z" fill="#e6eef8" />
      </svg>
      <div className="bex-ground" />

      {TUFTS.map((left, i) => (
        <svg key={"t" + i} className="bex-tuft" style={{ left: left + "%", transform: i % 2 ? "scaleX(-1)" : undefined }} viewBox="0 0 26 22" aria-hidden="true">
          <path d="M13 22 C12 14 9 8 3 2 C10 6 13 11 13 22Z" fill="#3f8a4f" />
          <path d="M13 22 C13 12 14 5 14 0 C17 7 17 14 13 22Z" fill="#56a566" />
          <path d="M13 22 C15 14 19 9 25 5 C20 11 17 16 13 22Z" fill="#3f8a4f" />
        </svg>
      ))}
      {STONES.map((stone, i) => (
        <span key={"r" + i} className="bex-stone" style={{ left: stone.left, bottom: stone.bottom, width: stone.w, height: stone.h }} />
      ))}

      {SNOW.map((flake, i) => (
        <span
          key={"f" + i}
          className="bex-flake"
          style={{
            left: flake.left + "%",
            width: flake.size,
            height: flake.size,
            opacity: flake.opacity,
            animationDuration: flake.duration + "s",
            animationDelay: flake.delay + "s",
            "--bex-drift": flake.drift + "px",
          }}
        />
      ))}

      <div className="bex-center">
        <div className="bex-logo">
          <img src={logoUrl} alt="Wissen" />
          {/* Santa cap on top of the logo mark */}
          <svg className="bex-cap" viewBox="0 0 120 90" aria-hidden="true">
            <path d="M14 68 C14 30 44 8 78 14 C94 17 104 30 109 44 C92 35 80 38 66 48 C48 60 30 68 14 68Z" fill="#d62828" />
            <path d="M30 56 C34 34 52 20 72 18 C56 28 44 40 40 58Z" fill="#ef4a4a" opacity="0.7" />
            <rect x="4" y="58" width="76" height="22" rx="11" fill="#ffffff" transform="rotate(-7 42 69)" />
            <circle cx="109" cy="44" r="11" fill="#ffffff" />
          </svg>
        </div>
        <h2 className="bex-title">Bulk Edit Screen not available for the exception cycle</h2>
      </div>
    </div>
  );
}