import { inr } from "@/lib/appraisal-data";

const NAVY = "#12304f";
const INK = "#102A43";
const LINE = "#E3E9EC";
const MUTED = "#5F7482";

// Exceptional cycle only: PB / RB month-wise card on the Detailed Screen,
// built from the month and instalment fields saved on the appraisal row.
export function ExceptionalBonusSchedule({ employee }) {
  if (!employee) return null;
  return (
    <section className="ds-card mb-3 overflow-hidden" aria-label="Exceptional monthly bonus schedule">
      <div className="flex items-center justify-between gap-3 px-4 py-3" style={{background:NAVY,color:"#fff"}}>
        <strong className="text-[13px]">Exceptional Bonus Schedule — {employee.empId}</strong>
        <span className="text-[11px] text-blue-100">PB / RB month-wise view</span>
      </div>
      <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
        {[
          {code:"PB",label:"Performance Bonus",amount:Number(employee.allocatedPBAmount || employee.newPBToBeOffered || 0),month:String(employee.monthPB || employee.pbMonth || ""),count:Number(employee.newPBInstallment || employee.pbInstallment || 1)},
          {code:"RB",label:"Retention Bonus",amount:Number(employee.newRB || employee.retentionBonus || 0),month:String(employee.monthRB || employee.rbMonth || ""),count:null},
        ].map((bonus) => {
          const schedule=bonus.month ? [{month:bonus.month,amount:bonus.amount}] : [];
          return <div key={bonus.code} className="overflow-hidden rounded-md border" style={{borderColor:LINE}}>
            <div className="flex items-center justify-between bg-[#eef3f3] px-3 py-2"><b className="text-[12px]" style={{color:INK}}>{bonus.label} ({bonus.code})</b><b className="text-[12px] tabular-nums" style={{color:INK}}>{inr(bonus.amount)}</b></div>
            <div className="overflow-x-auto"><table className="w-full text-[11px]"><thead><tr className="text-left" style={{color:MUTED}}><th className="px-3 py-2">Month</th><th className="px-3 py-2 text-right">Instalment</th>{bonus.code === "PB" ? <th className="px-3 py-2 text-right">Instalments</th> : null}</tr></thead>
              <tbody>{schedule.map((item)=> <tr key={item.month} className="border-t" style={{borderColor:LINE}}><td className="px-3 py-2">{item.month}</td><td className="px-3 py-2 text-right tabular-nums">{inr(item.amount)}</td>{bonus.code === "PB" ? <td className="px-3 py-2 text-right" style={{color:MUTED}}>{bonus.count || "—"}</td> : null}</tr>)}</tbody>
            </table></div>
            {!bonus.month && <p className="px-3 pb-2 text-[10px]" style={{color:MUTED}}>No payment month is saved for this bonus yet. Add it in the Appraisal Sheet PB/RB tab.</p>}
          </div>;
        })}
      </div>
    </section>
  );
}
