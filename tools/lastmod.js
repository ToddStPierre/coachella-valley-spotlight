/* Real <lastmod> dates from git history (2026-12-03): the day a page's own content last changed, not the day the site was built.
   Listings and golf courses: their record in data/. Town and category pages: the newest of their listings. Hand-made pages: their
   <main>. Needs full history (fetch-depth: 0); without it, or on any error, it returns what it has and the rest get no date. */
const { execFileSync } = require("child_process"), fs = require("fs"), path = require("path"), vm = require("vm");
module.exports = function (root, landing) {
  const out = {}, git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
  try { if (git("rev-parse", "--is-shallow-repository").trim() === "true") return out; } catch { return out; }
  const log = f => git("log", "--reverse", "--format=%H %cs", "--", f).trim().split("\n").filter(Boolean).map(l => l.split(" "));
  const walk = (file, pick) => { // pick(text) -> { path: content }; keeps the date each path's content last changed
    const last = {};
    for (const [h, day] of log(file)) {
      let got; try { got = pick(git("show", `${h}:${file}`)); } catch { continue; }
      for (const k in got) if (last[k] !== got[k]) { last[k] = got[k]; out[k] = day; }
    }
  };
  const records = (key, prefix, text) => {
    const ctx = { window: { CVS: {} } }; vm.runInNewContext(text, ctx, { timeout: 5000 });
    return Object.fromEntries((ctx.window.CVS[key] || []).filter(x => x.slug).map(x => { const { googlePlaceId, adSize, ...c } = x; return [`${prefix}/${x.slug}/`, JSON.stringify(c)]; }));
  };
  try { walk("data/directory.js", t => records("directory", "business", t)); } catch {}
  try { walk("data/golf.js", t => records("golf", "golf", t)); } catch {}
  for (const f of fs.readdirSync(root).filter(f => f.endsWith(".html"))) {
    const u = f === "index.html" ? "" : f.replace(/\.html$/, "");
    try { walk(f, t => ({ [u]: ((t.match(/<main[\s\S]*<\/main>/) || [""])[0]).replace(/\?v=[\w.]+/g, "") })); } catch {}
  }
  for (const p of landing) { const d = p.items.map(b => out[`business/${b.slug}/`]).filter(Boolean).sort().pop(); if (d) out[p.path] = d; }
  return out;
};
