// Is this login on the Exceptional approval process (Approval Matrix levels /
// default approver roles)? The answer only changes when the Approval Matrix
// or the login's access changes, so it is read once per page load and shared
// by the Exceptional Sheet and Detail screens. Any save clears it, so a
// change to the Approval Matrix is picked up on the next screen.
import { onCatalystWrite } from "@/lib/catalyst-api";
import { payrollCycleRequest } from "@/lib/payroll-cycle-api";

let shared = null;

onCatalystWrite(() => {
  shared = null;
});

export function loadExceptionalApprover() {
  if (!shared) {
    const promise = payrollCycleRequest("exceptional-approver", { fresh: true });
    shared = promise;
    // A failed read is not kept; the next screen asks again.
    promise.catch(() => {
      if (shared === promise) shared = null;
    });
  }
  return shared;
}
