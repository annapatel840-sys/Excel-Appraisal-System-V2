import { AppShell } from "@/components/appraisal/AppShell";
import { DetailScreenPage } from "@/components/appraisal/DetailScreenPage";

// Exceptional uses the same Detailed Screen structure as Annual.
// PB and RB belong inside the employee details area; do not render a
// separate bonus-schedule section above the employee history.
export function ExceptionalDetailPage() {
  return (
    <AppShell>
      <DetailScreenPage />
    </AppShell>
  );
}
