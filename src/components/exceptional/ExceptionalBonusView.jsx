// Exceptional cycle only: the Consolidated, PB and RB tabs of the Exceptional
// Appraisal Sheet. Edits go through the normal appraisal save (updateCell).

export function ExceptionalBonusView({ rows, tab, onEmployeeOpen, onUpdate, readOnly }) {
  const money = (value) => value === undefined || value === null || value === "" ? "—" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
  const get = (row, keys) => { for (const key of keys) if (row && row[key] !== undefined && row[key] !== null && row[key] !== "") return row[key]; return ""; };
  const isPB = tab === "PB";
  const kind = isPB ? "PB" : "RB";
  const pb = (row) => get(row, ["allocatedPBAmount","newPBToBeOffered","performanceBonus"]);
  const rb = (row) => get(row, ["newRB","retentionBonus"]);
  const bonusRows = rows.map((row) => ({
    row,
    amount: isPB ? pb(row) : rb(row),
    month: get(row, isPB ? ["monthPB","pbMonth"] : ["monthRB","rbMonth"]),
    instalments: get(row, isPB ? ["newPBInstallment","pbInstallment"] : ["rbInstallment"]),
    status: get(row, isPB ? ["pbPaymentStatus","paymentStatusPB"] : ["rbPaymentStatus","paymentStatusRB"]),
  })).filter((item) => item.amount !== "" || item.month !== "");
  if (tab === "Consolidated") {
    const headings = ["PB to be Paid","PB for This Year","New PB","PB Delta","RB to be Paid","RB for This Year","New RB","RB Delta","Total Bonus Delta"];
    return <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white"><table className="min-w-[1150px] w-full border-collapse">
      <thead className="sticky top-0 bg-[#12304F] text-white"><tr><th className="px-3 py-3 text-left text-xs">Employee</th>{headings.map((h)=><th key={h} className="px-3 py-3 text-right text-xs">{h}</th>)}</tr></thead>
      <tbody>{rows.map((row)=>{const p=Number(pb(row))||0,r=Number(rb(row))||0,pt=Number(get(row,["pbToBePaid"]))||0,rt=Number(get(row,["rbToBePaid"]))||0,pd=p-pt,rd=r-rt;const vals=[get(row,["pbToBePaid"]),pb(row),get(row,["newPBToBeOffered"]),pd,get(row,["rbToBePaid"]),rb(row),rb(row),rd,pd+rd];return <tr key={row.id} className="hover:bg-[#f5f8fc]"><td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-left"><button className="text-xs font-semibold text-[#1559a6] hover:underline" onClick={()=>onEmployeeOpen(row)}>{row.empId} - {row.name}</button><div className="text-[10px] text-slate-500">{row.designation||"—"}</div></td>{vals.map((v,i)=><td key={i} className="border-b border-r border-[#e1e7ef] px-3 py-2 text-right text-xs tabular-nums">{money(v)}</td>)}</tr>;})}</tbody>
    </table></div>;
  }
  return <div className="overflow-auto rounded-md border border-[#d9dee7] bg-white"><table className="min-w-[1050px] w-full border-collapse">
    <thead className="sticky top-0 bg-[#12304F] text-white"><tr>{["Employee","Designation","Month","Annual Amount","Instalments","Payment Status","Appraisal Status"].map((h)=><th key={h} className="px-3 py-3 text-left text-xs">{h}</th>)}</tr></thead>
    <tbody>{bonusRows.map((item)=><tr key={item.row.id} className="hover:bg-[#f5f8fc]">
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2"><button className="text-xs font-semibold text-[#1559a6] hover:underline" onClick={()=>onEmployeeOpen(item.row)}>{item.row.empId} - {item.row.name}</button></td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-xs">{item.row.designation||"—"}</td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-xs"><select disabled={readOnly} value={item.month} onChange={(event)=>onUpdate(item.row.id, isPB ? "monthPB" : "monthRB", event.target.value, "Exceptional "+kind+" month")} className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"><option value="">Not set</option>{["Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan","Feb","Mar"].map((m)=><option key={m} value={m}>{m}</option>)}</select></td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-right text-xs"><input type="number" min="0" disabled={readOnly} value={item.amount} onChange={(event)=>onUpdate(item.row.id, isPB ? "allocatedPBAmount" : "newRB", event.target.value, "Exceptional "+kind+" amount")} className="h-8 w-28 rounded border border-slate-300 bg-white px-2 text-right text-xs disabled:bg-slate-50" /></td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-right text-xs">{isPB ? <input type="number" min="1" max="12" disabled={readOnly} value={item.instalments || 1} onChange={(event)=>onUpdate(item.row.id, "pbInstallment", event.target.value, "Exceptional PB instalment count")} className="h-8 w-16 rounded border border-slate-300 bg-white px-2 text-right text-xs disabled:bg-slate-50" /> : "—"}</td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-xs">{item.status||"Not recorded in current sheet data"}</td>
      <td className="border-b border-r border-[#e1e7ef] px-3 py-2 text-xs">{item.row.status||item.row.eligibleStatus||"—"}</td>
    </tr>)}
    {!bonusRows.length && <tr><td colSpan={7} className="p-8 text-center text-xs text-slate-500">No PB or RB amount or payment month is saved for the selected employees.</td></tr>}
    </tbody></table></div>;
}
