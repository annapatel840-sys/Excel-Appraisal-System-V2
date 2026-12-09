import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useViewAs } from "@/lib/view-as-store";
import { cn } from "@/lib/utils";

export function ViewAsSelect({ className }) {
  const { effectiveId, setViewAs, availableRoles } = useViewAs();
  return (
    <select
      value={effectiveId}
      onChange={(event) => setViewAs(event.target.value)}
      aria-label="View as role"
      className={cn(
        "h-7 rounded-md font-sans border border-white/30 bg-white px-1.5 text-[11px] font-medium text-[#102a43] outline-none focus:ring-2 focus:ring-white/40",
        className,
      )}
    >
      {availableRoles.map((role) => (
        <option key={role.id} value={role.id}>
          {role.label}
        </option>
      ))}
    </select>
  );
}

/**
 * Top-bar "View as" dropdown. Same look as the Location · Cycle dropdown beside it
 * (rounded trigger, rounded menu, small gap between the field and the menu), reusing
 * its em-location-* styles.
 */
function ViewAsMenu({ isVertical }) {
  const { effectiveId, setViewAs, availableRoles } = useViewAs();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const closeOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const current = availableRoles.find((role) => role.id === effectiveId);
  return (
    <div className="em-location-control">
      <div className="em-location-dropdown" ref={ref}>
        <button
          type="button"
          className={cn(
            "em-status-select em-location-select em-location-trigger app-header-location-trigger",
            isVertical && "w-full",
          )}
          aria-label="View as role"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span>{current?.label || "Select role"}</span>
          <ChevronDown size={14} />
        </button>
        {open && (
          <div className="em-location-menu" role="listbox" aria-label="View as role">
            {availableRoles.map((role) => (
              <button
                key={role.id}
                type="button"
                role="option"
                aria-selected={role.id === effectiveId}
                onClick={() => {
                  setViewAs(role.id);
                  setOpen(false);
                }}
              >
                <span>{role.label}</span>
                {role.id === effectiveId && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Top-bar role switcher: View as [dropdown].
 * HR logins (HR / Tech-ED / Comp Manager) and Tech-ED logins (Tech-ED /
 * Comp Manager) see it; everyone else gets nothing here.
 */
export function ViewAsSwitcher({ isVertical }) {
  const { canSwitch } = useViewAs();
  if (!canSwitch) return null;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-2",
        isVertical && "flex-col items-stretch gap-1.5",
      )}
    >
      <div
        className={cn(
          "app-header-location flex items-center gap-1.5 text-[11px] text-white/75",
          isVertical && "flex-col items-stretch gap-1",
        )}
      >
        <span>View as</span>
        <ViewAsMenu isVertical={isVertical} />
      </div>
    </div>
  );
}