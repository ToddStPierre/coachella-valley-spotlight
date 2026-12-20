/* POSTCARD ROUTES HIDDEN FROM THE PUBLIC SITE
   Shown (Todd, 2026-12-16): El Paseo and Rancho Mirage only. Indian Wells, La Quinta and La Quinta - PGA West came off
   2026-12-16 (route trim, approved 2026-12-06). January is one card: El Paseo. Rancho Mirage starts Feb 18 (CVS_HIDDEN_CARDS).
   Sun City Palm Desert shows only its Dec 17, 2026 card, and comes off by itself after that card's artwork deadline.
   Todd, 2026-12-20: HQ matches the public calendar. The hidden cards were taken out of data/mailings.js, so HQ and the
   booking Worker no longer list them. The routes stay in data/routes.js and the booking Worker's route list.
   Load this right after data/mailings.js on public pages only. Never load it on stats.html.
   To bring a city back: delete its id from the list below AND add its cards in HQ (Mailings & money), which writes
   data/mailings.js. To bring Sun City back: empty CVS_LAST_CARD and add its cards the same way. */
window.CVS_HIDDEN_ROUTES = [
  "palm-springs", "cathedral-city", "indio",
  "coachella", "desert-hot-springs",
  "indian-wells", "la-quinta", "la-quinta-pga-west"
];
// Single cards hidden from the public site ("route:mail date"). Todd 2026-12-16: January sells El Paseo only.
window.CVS_HIDDEN_CARDS = ["rancho-mirage:2027-01-21"];
// Routes that end with one last card: cards after this mail date are hidden.
window.CVS_LAST_CARD = { "sun-city-palm-desert": "2026-12-17" };
(function () {
  var hide = window.CVS_HIDDEN_ROUTES, last = window.CVS_LAST_CARD, cardsOff = window.CVS_HIDDEN_CARDS || [], t = new Date();
  var today = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2);
  var all = (window.CVS_MAILINGS || []).filter(function (m) { return !(last[m.route] && m.mail > last[m.route]) && cardsOff.indexOf(m.route + ":" + m.mail) < 0; });
  Object.keys(last).forEach(function (r) {
    if (!all.some(function (m) { return m.route === r && m.deadline >= today; })) hide.push(r);
  });
  window.CVS_MAILINGS = all.filter(function (m) { return hide.indexOf(m.route) < 0; });
})();
