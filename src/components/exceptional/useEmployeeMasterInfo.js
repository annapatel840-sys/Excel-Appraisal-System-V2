import { useEffect, useState } from "react";

import { fetchEmployeeMasterEmployees } from "@/lib/employee-master-data";

/*
 * Employee Master details for ONE employee, for the Exceptional panel:
 * Date of Joining and the two experience figures. They are read from
 * Employee Master itself (not from the appraisal rows, which an employee added
 * only to the Exceptional cycle may not be in). One read per employee, kept for
 * the page's life; a failed read is not kept, so the next open tries again.
 */

const keyOf = (value) => String(value ?? "").trim().toLowerCase();
const reads = new Map();

function readMaster(empId) {
  const key = keyOf(empId);
  if (!reads.has(key)) {
    const read = fetchEmployeeMasterEmployees({ search: String(empId).trim(), limit: 10 })
      .then((result) => (result.data || []).find((row) => keyOf(row.empId) === key) || null)
      .catch((error) => {
        reads.delete(key);
        throw error;
      });
    reads.set(key, read);
  }
  return reads.get(key);
}

export function useEmployeeMasterInfo(empId) {
  const [state, setState] = useState({ empId: "", master: null });

  useEffect(() => {
    if (!keyOf(empId)) return undefined;
    let cancelled = false;
    readMaster(empId)
      .then((master) => {
        if (!cancelled) setState({ empId: keyOf(empId), master });
      })
      .catch(() => {
        if (!cancelled) setState({ empId: keyOf(empId), master: null });
      });
    return () => {
      cancelled = true;
    };
  }, [empId]);

  // Ignore an answer that belongs to the employee shown before this one.
  return state.empId === keyOf(empId) ? state.master : null;
}