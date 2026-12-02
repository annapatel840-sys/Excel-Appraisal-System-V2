import body from "./pfEngine.body.txt?raw";

/* Starts the Dashboard tab (Home mock v125) inside `host`, the .pfx element that
   DashboardPf renders. The mock's own script is kept as plain text in
   pfEngine.body.txt and run here as a function, so it behaves exactly like the
   approved HTML. It only ever looks inside `host`, and every listener it puts on
   the page is removed again by destroy().

   Returns { setRole(label), destroy() }; label is "HR", "Tech ED" or "Comp Manager". */
// eslint-disable-next-line no-new-func
const factory = new Function("document", "host", "opts", "subs", "realDoc", body);

export function mountPf(host, opts = {}) {
  const realDoc = document;
  const subs = [];
  const doc = {
    getElementById: (id) => host.querySelector(`#${id}`),
    querySelector: (s) => host.querySelector(s),
    querySelectorAll: (s) => host.querySelectorAll(s),
    createElement: (t) => realDoc.createElement(t),
    elementFromPoint: (x, y) => realDoc.elementFromPoint(x, y),
    head: host,
    body: host,
    addEventListener: (type, fn, cap) => {
      realDoc.addEventListener(type, fn, cap);
      subs.push([type, fn, cap]);
    },
  };
  return factory(doc, host, opts, subs, realDoc);
}