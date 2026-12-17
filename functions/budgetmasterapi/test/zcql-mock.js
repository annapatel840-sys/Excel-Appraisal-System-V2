/* Minimal in-memory ZCQL for the budgetmasterapi tests. Understands exactly the
   keyset-paged queries the function issues:
     SELECT * FROM T WHERE [(<col IN (...) [OR ...]>) AND ...] ROWID > n ORDER BY ROWID ASC LIMIT k
   Every query is appended to runQuery.log so tests can assert what was read. */
"use strict";
function runQuery(tables, sql) {
  runQuery.log.push(sql);
  const m = sql.match(
    /FROM\s+(\w+)\s+WHERE\s+([\s\S]*?)\s+ORDER BY ROWID ASC(?:\s+LIMIT\s+(\d+))?\s*$/i,
  );
  if (!m) throw new Error("zcql mock: unsupported query: " + sql);
  const [, name, where, limit] = m;
  const js = where
    .replace(/(\w+)\s+IN\s*\(([^)]*)\)/g, (_, c, l) => `__in(r,"${c}",[${l}])`)
    .replace(/ROWID\s*>\s*(\d+)/g, "(BigInt(r.ROWID) > $1n)")
    .replace(/\bAND\b/g, "&&")
    .replace(/\bOR\b/g, "||");
  const __in = (r, c, list) => list.map(String).includes(String(r[c]));
  const test = new Function("r", "__in", "return !!(" + js + ");");
  return (tables[name] || [])
    .filter((r) => test(r, __in))
    .slice(0, Number(limit || 300))
    .map((r) => ({ [name]: { ...r } }));
}
runQuery.log = [];
module.exports = { runQuery };