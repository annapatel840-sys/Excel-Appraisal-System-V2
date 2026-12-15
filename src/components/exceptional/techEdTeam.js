/*
 * Exceptional cycle, Tech-ED login: "Add employee" lists only the employees whose
 * Tech-ED is this login. HR and every other login keep the full list.
 *
 * The Tech-ED of an employee is read from the candidate itself when the list carries
 * it, otherwise from the login's own Appraisal roster row of that employee. The value
 * is a plain id / name / email or "EMPxxxx - Name". An employee with no Tech-ED known
 * is left out for a Tech-ED login.
 */

const norm = (value) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const TECH_ED_FIELDS = ["appraiserTechED", "appraiser_tech_ed", "appraiserTechEd", "techEd", "tech_ed"];
const techEdOf = (row) => TECH_ED_FIELDS.map((key) => row?.[key]).find((v) => norm(v)) || "";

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

export function onlyMyTechEdTeam(candidates, user, rosterRows = []) {
  const identities = identitiesOf(user);
  if (!identities.length) return [];
  const roster = new Map();
  (rosterRows || []).forEach((row) => {
    const key = norm(row?.empId || row?.emp_id);
    if (key && !roster.has(key)) roster.set(key, row);
  });
  return (candidates || []).filter((candidate) => {
    const own = roster.get(norm(candidate?.empId || candidate?.emp_id));
    return ownedBy(techEdOf(candidate) || techEdOf(own), identities);
  });
}