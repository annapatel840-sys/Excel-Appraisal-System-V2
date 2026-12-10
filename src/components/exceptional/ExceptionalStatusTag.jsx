import { STATUS_META, canonicalStatus } from "./exceptional-status";

// Coloured status pill (reference ".tg"). `status` is any status text; the
// colour comes from its canonical status and `label` overrides the text.
export function ExceptionalStatusTag({ status, label }) {
  const key = STATUS_META[status] ? status : canonicalStatus(status);
  const meta = STATUS_META[key] || STATUS_META.Draft;
  return (
    <span
      className="inline-block whitespace-nowrap rounded-[10px] px-[9px] py-[2px] text-[11px] font-bold"
      style={{ background: meta.bg, color: meta.fg }}
      title={meta.help}
    >
      {label ?? key}
    </span>
  );
}