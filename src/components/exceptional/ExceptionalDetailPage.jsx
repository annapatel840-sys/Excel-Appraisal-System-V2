import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";

import { ExceptionalBonusSchedule } from "./ExceptionalBonusSchedule";

// The Detailed Screen shown while the Exceptional cycle is selected
// (route /exceptional-detail): the shared Detailed Screen plus the
// Exceptional PB / RB month-wise card above the employee history.
export function ExceptionalDetailPage() {
  return (
    <AppShell>
      <DetailScreenPage
        renderBeforeHistory={(employee) => <ExceptionalBonusSchedule employee={employee} />}
      />
    </AppShell>
  );
}
