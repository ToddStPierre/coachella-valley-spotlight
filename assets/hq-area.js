/* More Views Pro HQ (moreviews.pro/hq/), added 2026-12-09.
   HQ is a copy of stats.html made by tools/build-hq.js. Its <base> points at coachellavalleyspotlight.com, so all
   of HQ's code still lives (and is edited) here. This file runs first on that page and:
   1. takes the admin key handed over from coachellavalleyspotlight.com/stats.html?to=hq (in the #k= fragment, never
      sent to a server), keeps it in this tab's sessionStorage and removes it from the address bar;
   2. with no key, sends you to the Spotlight site to sign in (your one Spotlight login), which sends you back here;
   3. picks the area (?site=, else the last one used, else Coachella Valley) and loads THAT area's data files;
   4. adds the area to every call to our two Workers, so lists show that area and edits go to that area's site.
   Only runs on the HQ page (window.HQ_PAGE is set by the generated page). */
(function () {
  if (!window.HQ_PAGE) return;
  var AREAS = {
    cv: { name: "Coachella Valley Spotlight", url: "https://coachellavalleyspotlight.com", live: true },
    pass: { name: "Pass Area Spotlight", url: "https://passareaspotlight.com", live: false } // live: true once the site is up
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

  // 2. No key: sign in on the Spotlight site, which hands the key back.
  if (!q.get("admin") && !store("cvs_admin")) {
    location.replace(AREAS.cv.url + "/stats.html?to=hq&site=" + encodeURIComponent(site));
    window.HQ_LEAVING = true;
  }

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
