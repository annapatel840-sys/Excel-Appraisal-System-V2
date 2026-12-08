import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Exceptional cycle only: right-hand reference drawer for the appraisal
// statuses and the approval matrix. It explains; it does not change rules.
export function ExceptionalStatusMatrixDrawer({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed right-0 top-0 left-auto h-[100dvh] max-h-[100dvh] w-[min(94vw,520px)] max-w-[520px] translate-x-0 translate-y-0 rounded-none border-l border-[#d9dee7] p-0 sm:rounded-none">
        <DialogHeader className="border-b border-[#e2e8f0] bg-[#12304F] px-5 py-4 text-left text-white">
          <DialogTitle className="text-base font-semibold text-white">Exceptional Status & Approval Matrix</DialogTitle>
          <p className="text-xs text-blue-100">Reference for the selected Exceptional cycle</p>
        </DialogHeader>
        <div className="h-[calc(100dvh-88px)] space-y-5 overflow-y-auto p-5">
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#12304F]">Appraisal status definitions</h3>
            {[
              ["Draft","Saved on the sheet; not sent for approval."],
              ["In approval","Waiting at the current configured approval level."],
              ["Sent back","Returned to the Tech-ED for correction and resubmission."],
              ["Approved","All configured approval levels have approved."],
              ["Rejected","Stopped by an approver."],
              ["Withdrawn","Withdrawn by the Tech-ED or system."],
              ["Cancelled","Cancelled after approval."],
            ].map(([name,desc])=><div key={name} className="rounded-md border border-[#e2e8f0] p-3"><b className="text-xs text-[#12304F]">{name}</b><p className="mt-1 text-xs text-slate-600">{desc}</p></div>)}
          </section>
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#12304F]">Approval matrix reference</h3>
            <p className="text-xs leading-relaxed text-slate-600">Approval levels, approver identities, thresholds and permitted actions must come from the HR-configured Exceptional approval matrix. This panel explains the status lifecycle; it does not change or create approval rules.</p>
            <div className="rounded-md border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs text-slate-600">To view or change the actual approval matrix, use the Exceptional configuration available to authorised HR users. No approval rule is inferred from this reference panel.</div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
