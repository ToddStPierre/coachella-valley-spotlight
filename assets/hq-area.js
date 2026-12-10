/* More Views Pro HQ (moreviews.pro/hq/), added 2026-12-09.
   HQ is a copy of stats.html made by tools/build-hq.js. Its <base> points at coachellavalleyspotlight.com, so all
   of HQ's code still lives (and is edited) here. This file runs first on that page and:
   1. takes the admin key handed over from coachellavalleyspotlight.com/stats.html?to=hq (in the #k= fragment, never
      sent to a server), keeps it in this tab's sessionStorage and removes it from the address bar;
   2. with no key, the page shows its own sign-in form (your one Spotlight login; since 2026-12-10);
   3. picks the area (?site=, else the last one used, else Coachella Valley) and loads THAT area's data files;
   4. adds the area to every call to our two Workers, so lists show that area and edits go to that area's site.
   Only runs on the HQ page (window.HQ_PAGE is set by the generated page). */
(function () {
  if (!window.HQ_PAGE) return;
  // Loading screen (2026-12-10): the page underneath is stats.html, which would show the plain Spotlight site
  // (header, "Admin" heading) until HQ's layout is built. Cover it in HQ's dark look until the shell is ready
  // (body.hq-ready, from admin-nav.js) or the sign-in screen shows (body.hq-login-on). If neither happens,
  // it lifts shortly after the page finishes loading, so an error message is never hidden.
  document.documentElement.classList.add("hq-boot");
  var bootCss = document.createElement("style");
  bootCss.textContent = "html.hq-boot{background:#15110e}" +
    "html.hq-boot body:not(.hq-ready):not(.hq-login-on){visibility:hidden}" +
    "html.hq-boot:not(.hq-up)::after{content:'Loading HQ\\2026';position:fixed;inset:0;display:grid;place-items:center;z-index:1;" +
    "background:radial-gradient(700px 420px at 0% 0%,rgba(240,163,58,.18),transparent 70%),radial-gradient(640px 480px at 100% 100%,rgba(201,102,122,.14),transparent 70%),#15110e;" +
    "color:#f0a33a;font:500 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em;text-transform:uppercase}";
  document.head.appendChild(bootCss);
  var lift = function () { document.documentElement.classList.add("hq-up"); document.documentElement.classList.remove("hq-boot"); };
  new MutationObserver(function (m, o) {
    if (document.body && /\b(hq-ready|hq-login-on)\b/.test(document.body.className)) { o.disconnect(); lift(); }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"] });
  window.addEventListener("load", function () { setTimeout(lift, 2500); });

  // In-page links (2026-12-10): the page's <base> is the Spotlight site, so a link like href="#routes" (every sidebar
  // section, "Money ->", "Staff activity log") would leave HQ for coachellavalleyspotlight.com/#routes. Keep them here.
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest("a[href^='#']"); if (!a || a.target === "_blank") return;
    var id = a.getAttribute("href").slice(1);
    e.preventDefault();
    if (!id) return;
    if (location.hash.slice(1) === id) { var el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth" }); return; }
    location.hash = id;
  }, true);

  var AREAS = {
    cv: { name: "Coachella Valley Spotlight", url: "https://coachellavalleyspotlight.com", live: true },
    pass: { name: "Pass Area Spotlight", url: "https://passareaspotlight.com", live: true } // live since 2026-12-09
  };
  var WORKERS = ["https://cvs-tracker.toddstpierre.workers.dev", "https://local-spotlight-reservations.toddstpierre.workers.dev"];
  var q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  var store = function (k, v) { try { if (v == null) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } };

  // 1. Key hand-off from the Spotlight site.
  // (Full address: the page's <base> is another site, so a short one would point there and be refused.)
  if (h.get("k")) { store("cvs_admin", h.get("k")); history.replaceState(null, "", location.origin + location.pathname + location.search); }

  // 3. Area.
  var saved = null; try { saved = localStorage.getItem("mvp_hq_site"); } catch (e) {}
  var site = q.get("site") || h.get("site") || saved || "cv";
  if (!AREAS[site] || !AREAS[site].live) site = "cv";
  try { localStorage.setItem("mvp_hq_site", site); } catch (e) {}
  window.HQ_AREAS = AREAS; window.HQ_SITE = site; window.HQ_AREA_URL = AREAS[site].url;

  // 2. No key: since 2026-12-10 you sign in right here on moreviews.pro/hq/ (the HQ sign-in form in stats.html),
  //    no trip to the Spotlight site.

  // Data files (directory, mailings, ...) come from the chosen area's site. Called by the generated page in place of
  // each <script src="data/...">, so they still load in the same order as on stats.html.
  window.HQ_DATA = function (file) { document.write('<script src="' + AREAS[site].url + "/data/" + file + '"><\/script>'); };

  // 4. Area on every Worker call: ?site= on GETs, "site" in JSON bodies, and the Leads list filtered to the area.
  var orig = window.fetch;
  window.HQ_TAG = function (url, init) {
    if (typeof url !== "string" || !WORKERS.some(function (w) { return url.indexOf(w) === 0; })) return [url, init];
    var method = String((init && init.method) || "GET").toUpperCase();
    if (method === "GET") {
      if (!/[?&]site=/.test(url)) url += (url.indexOf("?") < 0 ? "?" : "&") + "site=" + site;
    } else if (init && typeof init.body === "string") {
      try {
        var b = JSON.parse(init.body);
        if (b && typeof b === "object" && !Array.isArray(b)) {
          if (!("site" in b)) b.site = site;
          if (b.fn === "getData" && (!b.args || !b.args.length)) b.args = [{ site: site }];
          init = Object.assign({}, init, { body: JSON.stringify(b) });
        }
      } catch (e) {}
    }
    return [url, init];
  };
  window.fetch = function (input, init) { var t = window.HQ_TAG(input, init); return orig.call(this, t[0], t[1]); };

  // The area switcher, under the HQ brand in the sidebar (admin-nav.js calls this). Changing the area reloads HQ.
  window.HQ_MOUNT = function (side) {
    var brand = side.querySelector(".hq-brand"); if (!brand) return;
    var box = document.createElement("label"); box.className = "hq-area";
    box.innerHTML = '<span>Area</span><select id="hq-site">' + Object.keys(AREAS).map(function (k) {
      return '<option value="' + k + '"' + (k === site ? " selected" : "") + (AREAS[k].live ? "" : " disabled") + ">" + AREAS[k].name + (AREAS[k].live ? "" : " (coming soon)") + "</option>";
    }).join("") + "</select>";
    brand.after(box);
    box.querySelector("select").addEventListener("change", function () {
      try { localStorage.setItem("mvp_hq_site", this.value); } catch (e) {}
      location.href = location.origin + location.pathname + "?site=" + encodeURIComponent(this.value);
    });
  };
})();
