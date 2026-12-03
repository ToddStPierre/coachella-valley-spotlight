/* POSTCARD ROUTES HIDDEN FROM THE PUBLIC SITE
   Shown (Todd, 2026-12-03): El Paseo, Rancho Mirage, Indian Wells, La Quinta and La Quinta - PGA West.
   Sun City Palm Desert shows only its Dec 17, 2026 card, and comes off by itself after that card's artwork deadline.
   The hidden routes stay in data/mailings.js, data/routes.js and the booking Worker, so the admin pages (stats.html) still see them.
   Load this right after data/mailings.js on public pages only. Never load it on stats.html.
   To bring a city back: delete its id from the list. To bring Sun City back: empty CVS_LAST_CARD. */
window.CVS_HIDDEN_ROUTES = [
  "palm-springs", "cathedral-city", "indio",
  "coachella", "desert-hot-springs"
];
// Routes that end with one last card: cards after this mail date are hidden.
window.CVS_LAST_CARD = { "sun-city-palm-desert": "2026-12-17" };
(function () {
  var hide = window.CVS_HIDDEN_ROUTES, last = window.CVS_LAST_CARD, t = new Date();
  var today = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2);
  var all = (window.CVS_MAILINGS || []).filter(function (m) { return !(last[m.route] && m.mail > last[m.route]); });
  Object.keys(last).forEach(function (r) {
    if (!all.some(function (m) { return m.route === r && m.deadline >= today; })) hide.push(r);
  });
  window.CVS_MAILINGS = all.filter(function (m) { return hide.indexOf(m.route) < 0; });
})();
