import { useEffect, useRef } from "react";

/**
 * Adds the same lightweight per-column filter and drag-resize affordances to
 * the four Exceptional grids without changing their data or save behaviour.
 */
export function ExceptionalTableTools({ children, tableKey }) {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const tables = [...root.querySelectorAll("table")];
    const cleanups = [];
    const style = document.createElement("style");
    style.textContent = `
      .exceptional-grid-filter { display:block; width:100%; min-width:54px; height:22px; margin-top:5px; padding:2px 5px; border:1px solid #b8c7d9; border-radius:4px; background:#fff; color:#12304f; font-size:10px; font-weight:400; }
      .exceptional-grid-filter-button { display:inline-flex; align-items:center; justify-content:center; width:19px; height:19px; margin-left:5px; border:1px solid #c4d1df; border-radius:4px; background:#fff; color:#12304f; font-size:12px; vertical-align:middle; cursor:pointer; }
      .exceptional-grid-resizer { position:absolute; top:0; right:-2px; z-index:5; width:7px; height:100%; cursor:col-resize; touch-action:none; }
      .exceptional-grid-resizer:hover { background:rgba(47,111,237,.18); }
    `;
    root.appendChild(style);

    tables.forEach((table) => {
      table.style.borderCollapse = "separate";
      table.style.borderSpacing = "0";
      const headRows = table.tHead?.rows;
      const header = headRows?.[headRows.length - 1];
      if (!header) return;
      const filters = new Map();
      const headerCells = [...header.cells];

      const applyFilters = () => {
        [...table.tBodies].forEach((body) => {
          const bodyRows = [...body.rows];
          const employeeFilter = filters.get(0) || "";
          if (employeeFilter) {
            body.style.display = body.textContent.toLowerCase().includes(employeeFilter) ? "" : "none";
            return;
          }
          body.style.display = "";
          bodyRows.forEach((row) => {
            const matches = [...filters.entries()].every(([index, value]) => {
              if (!value) return true;
              const cell = row.cells[index];
              return !cell || cell.textContent.toLowerCase().includes(value);
            });
            row.style.display = matches ? "" : "none";
          });
        });
      };

      headerCells.forEach((cell, index) => {
        cell.style.position = "relative";
        if (!cell.querySelector(".exceptional-grid-filter-button")) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "exceptional-grid-filter-button";
          button.title = "Filter this column";
          button.setAttribute("aria-label", "Filter column " + (cell.textContent.trim() || index + 1));
          button.textContent = "⌕";
          const input = document.createElement("input");
          input.type = "search";
          input.className = "exceptional-grid-filter";
          input.placeholder = "Filter…";
          input.hidden = true;
          input.addEventListener("input", () => {
            const value = input.value.trim().toLowerCase();
            if (value) filters.set(index, value);
            else filters.delete(index);
            button.style.background = value ? "#dceaff" : "#fff";
            applyFilters();
          });
          button.addEventListener("click", () => {
            input.hidden = !input.hidden;
            if (!input.hidden) input.focus();
            else if (!input.value) filters.delete(index);
          });
          cell.append(button, input);
        }

        if (!cell.querySelector(".exceptional-grid-resizer")) {
          const handle = document.createElement("span");
          handle.className = "exceptional-grid-resizer";
          handle.title = "Drag to resize column";
          handle.addEventListener("pointerdown", (event) => {
            event.preventDefault();
            event.stopPropagation();
            const startX = event.clientX;
            const startWidth = cell.getBoundingClientRect().width;
            const move = (moveEvent) => {
              const width = Math.max(70, Math.min(520, startWidth + moveEvent.clientX - startX));
              [...table.rows].forEach((row) => {
                const target = row.cells[index];
                if (target) {
                  target.style.width = width + "px";
                  target.style.minWidth = width + "px";
                  target.style.maxWidth = width + "px";
                }
              });
            };
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up, { once: true });
          });
          cell.appendChild(handle);
        }
      });

      // Banded rows match the Annual sheet. Preserve explicit total/footer rows.
      let bandIndex = 0;
      [...table.tBodies].forEach((body) => {
        [...body.rows].forEach((row) => {
          const label = row.textContent.trim().toLowerCase();
          if (label.startsWith("total") || label.includes("employee total")) return;
          const background = bandIndex++ % 2 === 0 ? "#ffffff" : "#e8edf4";
          [...row.cells].forEach((cell) => {
            if (!cell.classList.contains("bg-[#dfe8f3]")) cell.style.backgroundColor = background;
          });
        });
      });
      cleanups.push(() => {
        [...table.querySelectorAll(".exceptional-grid-filter-button,.exceptional-grid-filter,.exceptional-grid-resizer")].forEach((node) => node.remove());
        [...table.rows].forEach((row) => [...row.cells].forEach((cell) => {
          cell.style.width = "";
          cell.style.minWidth = "";
          cell.style.maxWidth = "";
          cell.style.backgroundColor = "";
        }));
      });
    });

    return () => {
      cleanups.forEach((cleanup) => cleanup());
      style.remove();
    };
  }, [tableKey]);

  return <div ref={rootRef} className="min-w-0">{children}</div>;
}
