// Extra styles of the Exceptional Detailed Screen panel. They sit on top of the
// shared PANEL_CSS (the .rp-* look) and only add what the Exceptional panel has
// on its own: the name header with the ⓘ card, key facts, the bonus-by-month
// cards, the history charts and the collapsible Insights sections.
export const EXC_PANEL_CSS = `
.xp-head{align-items:flex-start}
.xp-who{display:flex;flex-direction:column;gap:1px}
.xp-nm{display:flex;align-items:center;gap:6px;font-size:14px;line-height:1.3;min-width:0}
.xp-nm .xp-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xp-id{font-size:11.5px;font-weight:700;color:#7CE0C3;flex:0 0 auto}
.xp-who small{color:#BCCCDC;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.xp-ii{flex:0 0 auto;width:18px;height:18px;border-radius:50%;border:1px solid rgba(255,255,255,.6);background:transparent;color:#fff;font-size:11px;line-height:1;cursor:pointer;padding:0}
.xp-ii:hover,.xp-ii[aria-expanded="true"]{background:rgba(255,255,255,.22)}
.xp-ip{background:#F4F7F9;border-bottom:1px solid var(--rp-line);padding:6px 16px;font-size:12px;display:flex;flex-direction:column;gap:2px}
.xp-ip em{font-style:normal;color:var(--rp-muted);font-weight:700;margin-right:6px}
.xp-sh{font-size:11px;font-weight:800;letter-spacing:.04em;color:#5B6B7E;margin:14px 0 6px;text-transform:none}
.xp-sh:first-child{margin-top:4px}
.xp-cards{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.xp-card{border:1px solid #E3E9EC;border-radius:8px;padding:6px 9px;display:flex;flex-direction:column;gap:1px;background:#fff;min-width:0}
.xp-card em{font-style:normal;font-size:10px;font-weight:700;letter-spacing:.03em;color:#6B7A89;line-height:1.25}
.xp-card b{font-size:13px;color:#102A43;overflow-wrap:anywhere}
.xp-card.xp-wide{grid-column:1 / -1}
.xp-card.xp-red{background:#FDECEC;border-color:#D64545;border-left-width:4px}.xp-card.xp-red b{color:#9B1C1C}
.xp-card.xp-amber{background:#FFF1D6;border-color:#E8A317;border-left-width:4px}.xp-card.xp-amber b{color:#7A4A00}
.xp-card.xp-green{background:#E8F6EE;border-color:#2E9B6A;border-left-width:4px}.xp-card.xp-green b{color:#14663F}
.xp-bg{width:100%;border-collapse:collapse;font-size:12px;margin-top:3px}
.xp-bg th{text-align:left;font-size:10px;color:var(--rp-muted);font-weight:700;padding:2px 4px;border-bottom:1px solid var(--rp-line)}
.xp-bg td,.xp-bg th.xp-r{padding:3px 4px;border-bottom:1px solid #F1F3F5}
.xp-bg tbody th{font-size:11px;color:#102A43}
.xp-kf{display:flex;flex-direction:column;gap:4px}
.xp-k{display:flex;flex-direction:column;gap:1px;padding:5px 9px;border-radius:7px;border-left:4px solid #C7CDD6;background:#F7F8FA;font-size:12px}
.xp-k em{font-style:normal;font-size:10px;font-weight:700;color:#6B7A89;letter-spacing:.03em}
.xp-k b{font-size:12px;color:#1F2937;font-weight:600;overflow-wrap:anywhere}
.xp-k-w{background:#FFF6E0;border-color:#E8A317}.xp-k-w em{color:#7A4A00}
.xp-k-a{background:#E8F1FB;border-color:#2563EB}
.xp-k-b{background:#F1ECFB;border-color:#7C3AED}
.xp-none{color:var(--rp-muted);font-size:12px}
.xp-cy{display:flex;align-items:center;gap:6px;margin:2px 0 8px;font-size:11.5px;color:#374151}
.xp-cy span{font-weight:700;color:#5B6B7E}
.xp-cy button{border:1px solid #D1D5DB;background:#fff;border-radius:14px;padding:2px 9px;font:inherit;font-size:11.5px;color:#374151;cursor:pointer}
.xp-cy button.on{background:#EEF0F3;border-color:#CBD2DA;color:var(--rp-ink);font-weight:700}
.xp-cy .xp-gear{margin-left:auto;border-radius:6px;padding:2px 8px}
.xp-sec{display:flex;flex-direction:column;align-items:flex-start;gap:1px;width:100%;text-align:left;border:1px solid var(--rp-line);background:#F7F8FA;border-radius:8px;padding:6px 10px;margin-top:8px;cursor:pointer;font:inherit}
.xp-sec b{font-size:12.5px;color:var(--rp-navy)}
.xp-sec span{font-size:11px;color:var(--rp-muted)}
.xp-sec.on{background:#EEF0F3;border-color:#CBD2DA}
.xp-w{border:1px solid #E8A317;background:#FFF6E0;border-radius:8px;padding:6px 9px;margin-top:8px;font-size:11.5px;color:#7A4A00;display:flex;flex-direction:column;gap:2px}
.xp-b{border:1px solid var(--rp-line);border-radius:10px;padding:8px 10px;margin-top:8px}
.xp-bh{display:flex;gap:8px;align-items:baseline;margin-bottom:6px}
.xp-bh b{font-size:13px;color:var(--rp-navy)}.xp-bh span{font-size:11px;color:var(--rp-muted)}
.xp-kp{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:6px}
.xp-kp div{display:flex;flex-direction:column;min-width:0}
.xp-kp em{font-style:normal;font-size:9.5px;font-weight:700;color:#6B7A89;line-height:1.2}
.xp-kp b{font-size:12.5px;color:#102A43}
.xp-kp b.nw{color:#2563EB}.xp-kp b.ok{color:var(--rp-green)}.xp-kp b.no{color:var(--rp-amber)}
.xp-t{width:100%;border-collapse:collapse;font-size:11.5px}
.xp-t th{text-align:left;font-size:10px;color:var(--rp-muted);font-weight:700;padding:3px 4px;border-bottom:1px solid var(--rp-line)}
.xp-t td{padding:3px 4px;border-bottom:1px solid #F1F3F5;vertical-align:top}
.xp-t tr.xp-r-new td{background:#EFF6FF}
.xp-t td small{display:block;color:var(--rp-muted);font-size:10px}
.xp-s{display:inline-block;border-radius:9px;padding:0 7px;font-size:10.5px;font-weight:700;line-height:17px;white-space:nowrap}
.xp-s-paid{background:#E8F6EE;color:#14663F}.xp-s-part{background:#FFF1D6;color:#7A4A00}
.xp-s-due{background:#EEF0F3;color:#374151}.xp-s-over{background:#FDECEC;color:#9B1C1C}.xp-s-new{background:#DBEAFE;color:#1D4ED8}
.xp-line{font-size:11.5px;color:#374151;margin:8px 0 4px;line-height:1.45}
.xp-ch{border:1px solid var(--rp-line);border-radius:10px;padding:6px 8px;margin-top:8px}
.xp-chh{display:flex;gap:10px;align-items:center;font-size:11.5px}
.xp-chh b{color:var(--rp-navy)}
.xp-lg{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--rp-muted)}
.xp-lg i{width:9px;height:9px;border-radius:2px;display:inline-block}
.xp-ch svg{width:100%;height:auto;display:block}
.xp-cn{font-size:10.5px;color:var(--rp-muted);margin-top:6px}
.xp-tl{list-style:none;margin:6px 0 0;padding:0 0 0 18px;position:relative}
.xp-tl::before{content:"";position:absolute;left:5px;top:8px;bottom:8px;width:1px;background:#E0E4EA}
.xp-tl li{position:relative;padding:5px 0 8px}
.xp-tl li i{position:absolute;left:-17px;top:10px;width:9px;height:9px;border-radius:50%;border:2px solid #C7CDD6;background:#fff}
.xp-tl li.live i{border-color:#2563EB;background:#2563EB}
.xp-tl li.mut b{color:var(--rp-muted);font-weight:600}
.xp-tl .xp-c{font-weight:800;color:var(--rp-navy);font-size:12px}
.xp-tl b{display:block;font-size:12.5px;color:#1F2937}
.xp-tl small{display:block;color:var(--rp-muted);font-size:11px}
.xp-tag{font-style:normal;font-size:10px;font-weight:700;border-radius:8px;padding:0 6px;margin-left:4px;background:#FFF1D6;color:#7A4A00}
.xp-tag.p{background:#E8F6EE;color:#14663F}.xp-tag.l{background:#DBEAFE;color:#1D4ED8}
.xp-vw{display:flex;flex-direction:column;gap:6px;margin:6px 0}
.xp-vw label{display:flex;gap:6px;align-items:center;font-size:12px}
.xp-own{font-size:10.5px;color:var(--rp-muted);font-weight:600;margin-left:6px;text-transform:none}
.xp-rs{margin-top:6px}
`;