/* Home page: "Events this week", "Deals from local businesses" and "Businesses by town" (added 2026-12-10).
   Fills the [data-nx] blocks in index.html from the live data, after app.js has prepared the events
   (window.CVS_EVENTS has weekly events moved to their next date) and the directory (window.CVS_RENDER). */
(function () {
 function run() {
  var D = window.CVS || {}, R = window.CVS_RENDER || {};
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function parse(s) { if (!s) return null; var p = String(s).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var weekEnd = new Date(today); weekEnd.setDate(weekEnd.getDate() + 7);
  function fmt(d) { return MON[d.getMonth()] + " " + d.getDate(); }

  // ---- Events this week ----
  var evBox = document.querySelector('[data-nx="events"]');
  if (evBox) {
    var range = document.querySelector('[data-nx="range"]');
    if (range) range.textContent = fmt(today) + " to " + (weekEnd.getMonth() === today.getMonth() ? weekEnd.getDate() : fmt(weekEnd));
    var seen = {};
    var list = (window.CVS_EVENTS || []).filter(function (e) {
      if (e.sample) return false;
      var start = parse(e.date), end = parse(e.endDate || e.date);
      return start && end && end >= today && start < weekEnd;
    }).map(function (e) {
      var start = parse(e.date);
      return { e: e, on: start < today ? today : start, ongoing: !e.weekly && start < today };
    }).sort(function (a, b) { return a.on - b.on || (a.e.weekly ? 1 : 0) - (b.e.weekly ? 1 : 0); })
      .filter(function (x) { var k = x.e.weekly ? (x.e.venue || x.e.title) : x.e.title; if (seen[k]) return false; seen[k] = 1; return true; })
      .slice(0, 6);
    if (!list.length) {
      evBox.innerHTML = '<li class="nx-empty">Nothing listed for this week yet. <a href="events">See the full calendar</a>.</li>';
    } else {
      evBox.innerHTML = list.map(function (x) {
        var e = x.e, end = parse(e.endDate);
        var when = e.weekly ? "Every " + e.weekly : (end && end > x.on ? "Through " + fmt(end) : DAYS[x.on.getDay()]);
        var href = e.feed ? e.url : "event/" + (window.CVS_EVENT_SLUG ? window.CVS_EVENT_SLUG(e) : "") + "/";
        if (e.feed && !e.url) href = "events";
        var out = e.feed && /^https?:/i.test(href) ? ' target="_blank" rel="noopener"' : "";
        var tile = x.ongoing ? '<span class="nx-date nx-date--now" aria-hidden="true"><small>On</small><b>Now</b></span>'
          : '<span class="nx-date" aria-hidden="true"><small>' + MON[x.on.getMonth()] + '</small><b>' + x.on.getDate() + '</b></span>';
        var time = e.time && !/^see /i.test(e.time) ? ' · <span>' + esc(e.time) + '</span>' : "";
        return '<li><a class="nx-row" href="' + esc(href) + '"' + out + '>' + tile +
          '<span class="nx-row-body"><span class="nx-row-title">' + esc(e.title) + '</span>' +
          '<span class="nx-row-meta"><span>' + esc(e.city) + '</span> · <span>' + esc(when) + '</span>' + time + '</span></span></a></li>';
      }).join("");
    }
  }

  // ---- Deals from local businesses (first 4 live deals, topped up with happy hours if there are fewer) ----
  var dealBox = document.querySelector('[data-nx="deals"]');
  if (dealBox) {
    var deals = (D.deals || []).filter(function (x) { var d = parse(x.expires); return !x.sample && (!d || d >= today); }).slice(0, 4);
    var busy = {}; deals.forEach(function (x) { busy[x.business] = 1; });
    (R.directory || []).filter(function (b) { return b.happyHour && !busy[b.name]; }).slice(0, Math.max(0, 4 - deals.length)).forEach(function (b) {
      deals.push({ offer: "Happy hour: " + b.happyHour, business: b.name, city: b.city, url: "business/" + (R.slugOf ? R.slugOf(b) : "") + "/", cta: "See the details" });
    });
    dealBox.innerHTML = deals.map(function (x) {
      var outside = /^https?:/i.test(x.url || "");
      return '<li><a class="nx-deal" href="' + esc(x.url || "deals") + '"' + (outside ? ' target="_blank" rel="noopener"' : "") + '>' +
        '<span class="nx-deal-biz">' + esc(x.business) + (x.city ? " · " + esc(x.city) : "") + '</span>' +
        '<span class="nx-deal-offer">' + esc(x.offer) + '</span>' +
        '<span class="nx-deal-cta">' + esc(x.cta || "Get this deal") + '</span></a></li>';
    }).join("");
  }

  // ---- Businesses by town: live counts ----
  var dir = (R.directory || D.directory || []).filter(function (b) { return !b.sample && !b.public; }); // same rule as data-count="businesses": no parks, trails or libraries
  var counts = {}; dir.forEach(function (b) { counts[b.city] = (counts[b.city] || 0) + 1; });
  [].forEach.call(document.querySelectorAll("[data-nx-town]"), function (el) {
    var n = counts[el.getAttribute("data-nx-town")] || 0;
    el.textContent = n + (n === 1 ? " local business" : " local businesses");
  });
  [].forEach.call(document.querySelectorAll('[data-nx="total"]'), function (el) { el.textContent = dir.length; });
 }
  try { run(); } catch (err) { if (window.console) console.error("home-week:", err); }
})();
