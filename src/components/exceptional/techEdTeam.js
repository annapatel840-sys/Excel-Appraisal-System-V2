import { useEffect, useState } from "react";

import { fetchAllEmployeeMasterEmployees } from "@/lib/employee-master-data";

/*
 * Exceptional cycle, Tech-ED login: "Add employee" lists only the employees whose
 * Tech-ED is this login. HR and every other login keep the full list.
 *
 * The Tech-ED of an employee is the "Tech-ED/BU Head Name" column of Employee Master
 * (tech_ed_bu_head_name, else tech_ed_name, else appraiser_tech_ed). It is a plain id / name / email or
 * "EMPxxxx - Name". If Employee Master cannot be read for this login, the Tech-ED
 * is taken from the candidate itself or from the login's own Appraisal roster row.
 * An employee with no Tech-ED known is left out for a Tech-ED login.
 */

const norm = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const first = (...values) => values.find((v) => norm(v)) || "";

const identitiesOf = (user) =>
  [user?.empId, user?.emp_id, user?.employeeId, user?.employee_id, user?.email, user?.email_id, user?.name]
    .map(norm)
    .filter(Boolean);

function ownedBy(techEd, identities) {
  const value = norm(techEd);
  if (!value) return false;
  const parts = value.match(/^(\S+)\s*-\s*(.+)$/);
  const candidates = parts ? [value, parts[1], parts[2]] : [value];
  return identities.some((identity) => candidates.includes(identity));
}

const fromRow = (row) =>
  first(row?.techEdBuHeadName, row?.tech_ed_bu_head_name, row?.appraiserTechED, row?.appraiser_tech_ed, row?.appraiserTechEd, row?.techEd, row?.tech_ed, row?.tech_ed_name);
// Employee Master: every Tech-ED column an employee can carry. The employee is the
// Tech-ED's own when any of them names the login.
const masterTechEds = (row) =>
  [
    row?.rawEmployee?.tech_ed_bu_head_name,
    row?.rawEmployee?.tech_ed_name,
    row?.rawEmployee?.appraiser_tech_ed,
    row?.appraiser,
    row?.superManager,
  ].filter((v) => norm(v));

// Employee Master, read once per page load; a failed read is not kept so the next open retries.
let masterRead = null;
export function useEmployeeMasterRows(enabled) {
  const [state, setState] = useState({ rows: null, failed: false });
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    if (!masterRead) {
      masterRead = fetchAllEmployeeMasterEmployees({ status: "active" }).catch((error) => {
        masterRead = null;
        throw error;
      });
    }
    masterRead
      .then((rows) => !cancelled && setState({ rows: Array.isArray(rows) ? rows : [], failed: false }))
      .catch(() => !cancelled && setState({ rows: null, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state; // rows: null until read; failed: Employee Master could not be read
}

export function onlyMyTechEdTeam(candidates, user, rosterRows = [], masterRows = null) {
  const identities = identitiesOf(user);
  // The login's own Employee Master row (found by id or email) adds its id and full name,
  // so "EMP002 - Ashok Kumar" still matches a login whose name is just "Ashok".
  const mine = new Set(identities);
  (masterRows || []).forEach((row) => {
    const hit = [row?.empId, row?.rawEmployee?.email_id, row?.managerMail].some((v) => norm(v) && mine.has(norm(v)));
    if (hit) [row?.empId, row?.name].map(norm).filter(Boolean).forEach((v) => identities.push(v));
  });
  if (!identities.length) return [];
  const byId = (list, pick) => {
    const map = new Map();
    (list || []).forEach((row) => {
      const key = norm(row?.empId || row?.emp_id);
      if (key && !map.has(key)) map.set(key, pick(row));
    });
    return map;
  };
  const master = masterRows ? byId(masterRows, masterTechEds) : null;
  const roster = byId(rosterRows, fromRow);
  return (candidates || []).filter((candidate) => {
    const key = norm(candidate?.empId || candidate?.emp_id);
    if (master) return (master.get(key) || []).some((techEd) => ownedBy(techEd, identities));
    return ownedBy(first(fromRow(candidate), roster.get(key)), identities);
  });
}