/* Admin: claim requests waiting, shown as a short banner at the top of HQ → Listings (stats.html?admin=KEY).
   2026-12-07: owners, and then claim requests, moved into each listing's drawer (assets/admin-listing-edit.js).
   Approve / Reject happen there. This banner only lists the waiting claims and opens the listing (data-edit).
   Each row carries data-claim so the Listings badge in the sidebar counts them. The drawer calls
   window.HQ_CLAIMS_CHANGED() after an approve or reject so the banner refreshes. */
(function () {
  var API = "https://cvs-tracker.toddstpierre.workers.dev";
  var admin = (new URLSearchParams(location.search).get("admin") || (function () { try { return sessionStorage.getItem("cvs_admin"); } catch (e) { return null; } })()); if (!admin || window.CVS_IS_REPORT) return;
  var dir = (window.CVS && window.CVS.directory) || [];
  function nameOf(s) { var b = dir.filter(function (x) { return x.slug === s; })[0]; return b ? b.name : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var box = document.createElement("div"); box.id = "owners-admin";
  document.getElementById("st-out").before(box);

  function load() {
    fetch(API + "/admin/owners?key=" + encodeURIComponent(admin)).then(function (r) { return r.json(); }).then(function (d) {
      var claims = (d && d.claims) || [];
      if (d.error || !claims.length) { box.innerHTML = ""; box.style.margin = "0"; return; }
      box.style.margin = "0 0 20px";
      box.innerHTML = '<div style="border:1px solid #efc9c2;background:#fff7f4;border-radius:12px;padding:14px 16px">' +
        '<b>' + claims.length + ' claim request' + (claims.length === 1 ? "" : "s") + ' waiting.</b> Call the business to confirm the person really works there, then approve or reject it on the listing.' +
        '<ul style="margin:10px 0 0;padding-left:18px">' + claims.map(function (c) {
          return '<li data-claim="' + c.id + '" style="margin:4px 0"><a href="#" data-edit="' + esc(c.slug) + '"><strong>' + esc(nameOf(c.slug)) + '</strong></a> · ' +
            esc(c.name) + (c.role ? " (" + esc(c.role) + ")" : "") + (c.phone ? " · " + esc(c.phone) : "") + " · sent " + esc((c.created_at || "").slice(0, 10)) + "</li>";
        }).join("") + "</ul></div>";
    }).catch(function () {});
  }
  window.HQ_CLAIMS_CHANGED = load;
  load();
})();
