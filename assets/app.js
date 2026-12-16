/* Coachella Valley Spotlight: renders listings from the files in /data. */
(function () {
  var D = window.CVS || {};
  // This site's settings (data/site.js, 2026-12-09). The defaults keep the valley site working if that file didn't load.
  var S = window.SITE || {}, S_NAME = S.name || "Coachella Valley Spotlight", S_URL = S.url || "https://coachellavalleyspotlight.com",
    S_DOMAIN = S.domain || "coachellavalleyspotlight.com", S_UTM = S.utm || "coachellavalleyspotlight", S_API = S.tracker || "https://cvs-tracker.toddstpierre.workers.dev";
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function parse(d) { if (!d) return null; var p = d.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(d) { return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function sample(x) { return x.sample ? '<span class="sample">SAMPLE</span>' : ""; }
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  // Referral partners: a visit with ?ref=<name> (e.g. ?ref=gracilyn) is remembered for 90 days in this browser.
  // The first partner wins; holds, payments and form submissions carry it so the partner gets credit.
  (function () {
    try {
      var r = (new URLSearchParams(location.search).get("ref") || "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30);
      var saved = JSON.parse(localStorage.getItem("cvs_ref") || "null");
      if (saved && Date.now() - saved.at > 90 * 864e5) { localStorage.removeItem("cvs_ref"); saved = null; }
      if (r && !saved) { localStorage.setItem("cvs_ref", JSON.stringify({ ref: r, at: Date.now() })); if (!window.CVS_NOTRACK && window.gtag) window.gtag("event", "referral_visit", { ref: r }); }
    } catch (e) {}
  })();
  window.CVS_REF = function () { try { var s = JSON.parse(localStorage.getItem("cvs_ref") || "null"); return s && Date.now() - s.at <= 90 * 864e5 ? s.ref : ""; } catch (e) { return ""; } };
  function eventSlug(e) { return (String(e.title).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").replace(/^(.{80}[^-]*).*$/, "$1")) + "-" + (e.weekly ? "weekly" : e.date); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  // Weekly events (weekly: "Saturday", optional from/until): show the next date, plus the next few for the date filter.
  function nextWeekly(e) {
    if (!e.weekly) return e;
    var dow = WEEKDAYS.indexOf(e.weekly), d = new Date(Math.max(today, parse(e.from) || today)), until = parse(e.until);
    if (dow < 0) return null;
    while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
    if (until && d > until) return null;
    var dates = [];
    for (var x = new Date(d), i = 0; i < 10 && (!until || x <= until); i++, x.setDate(x.getDate() + 7)) dates.push(iso(x));
    var out = {}; for (var k in e) out[k] = e[k];
    out.date = iso(d); out.dates = dates; out.recurring = "Every " + e.weekly;
    return out;
  }
  // Add to calendar. Times like "7:00 PM", "8 AM to 1 PM", "Doors 7PM"; no time = all-day.
  function calTimes(e) {
    var m = String(e.time || "").match(/(\d{1,2})(?::(\d\d))?\s*([AP])\.?M\b(?:[^0-9]{1,6}(\d{1,2})(?::(\d\d))?\s*([AP])\.?M\b)?/i);
    if (!m || e.endDate) return null;
    var h = function (hh, ap) { return (+hh % 12) + (/p/i.test(ap) ? 12 : 0); };
    var s = h(m[1], m[3]) * 60 + (+m[2] || 0), en = m[4] ? h(m[4], m[6]) * 60 + (+m[5] || 0) : s + 120;
    if (en <= s) en = s + 120;
    var f = function (t) { return ("0" + Math.floor(t / 60) % 24).slice(-2) + ("0" + t % 60).slice(-2) + "00"; };
    return { start: f(s), end: en >= 1440 ? "235900" : f(en) };
  }
  function calInfo(e) {
    var t = calTimes(e), d = e.date.replace(/-/g, ""), last = parse(e.endDate || e.date); last.setDate(last.getDate() + 1);
    return { t: t, start: t ? d + "T" + t.start : d, end: t ? d + "T" + t.end : iso(last).replace(/-/g, ""),
      where: [e.venue, e.city ? e.city + ", CA" : ""].filter(Boolean).join(", "),
      more: e.feed ? e.url : S_URL + "/event/" + eventSlug(e) + "/",
      rule: e.weekly ? "RRULE:FREQ=WEEKLY" + (e.until ? ";UNTIL=" + e.until.replace(/-/g, "") + "T235959Z" : "") : "" };
  }
  function googleCal(e) {
    var c = calInfo(e);
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(e.title) + "&dates=" + c.start + "/" + c.end +
      (c.t ? "&ctz=America/Los_Angeles" : "") + "&location=" + encodeURIComponent(c.where) + "&details=" + encodeURIComponent("Details: " + c.more) + (c.rule ? "&recur=" + encodeURIComponent(c.rule) : "");
  }
  function icsText(e) {
    var c = calInfo(e), x = function (s) { return String(s).replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"); };
    var tz = c.t ? ";TZID=America/Los_Angeles:" : ";VALUE=DATE:";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//" + S_NAME + "//Events//EN", "CALSCALE:GREGORIAN",
      c.t ? "BEGIN:VTIMEZONE\r\nTZID:America/Los_Angeles\r\nBEGIN:DAYLIGHT\r\nTZOFFSETFROM:-0800\r\nTZOFFSETTO:-0700\r\nTZNAME:PDT\r\nDTSTART:19700308T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU\r\nEND:DAYLIGHT\r\nBEGIN:STANDARD\r\nTZOFFSETFROM:-0700\r\nTZOFFSETTO:-0800\r\nTZNAME:PST\r\nDTSTART:19701101T020000\r\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU\r\nEND:STANDARD\r\nEND:VTIMEZONE" : "",
      "BEGIN:VEVENT", "UID:" + eventSlug(e) + "@" + S_DOMAIN, "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART" + tz + c.start, "DTEND" + tz + c.end, c.rule, "SUMMARY:" + x(e.title), "LOCATION:" + x(c.where), "DESCRIPTION:" + x("Details: " + c.more), "URL:" + c.more,
      "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
  }
  // Icons for add-to-calendar (Google "G" mark from Simple Icons, CC0; the others are drawn here).
  var ICON = {
    cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"/></svg>',
    ics: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4M12 12.5v6M9.5 16l2.5 2.5 2.5-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };
  function calLinks(e) {
    return '<span class="cal-links"><span class="cal-label" title="Add to calendar">' + ICON.cal + '<span class="sr-only">Add to calendar:</span></span>' +
      '<a class="cal-btn" href="' + esc(googleCal(e)) + '" target="_blank" rel="noopener" title="Add to Google Calendar" aria-label="Add to Google Calendar">' + ICON.google + '</a>' +
      '<a class="cal-btn" href="#" data-ics="' + esc(eventSlug(e)) + '" title="Add to Apple Calendar or Outlook (.ics file)" aria-label="Add to Apple Calendar or Outlook">' + ICON.ics + '</a></span>';
  }
  function slugOf(b) { return b.slug || String(b.name).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  // Stable id for a deal (used for the claim button, the redemption code and the "already claimed" check).
  function dealKey(x) { return (x.business + "-" + x.offer).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  // Short redemption code, deterministic from the deal so it is the same every time it's opened.
  function claimCode(key) { var h = 0; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0; return "CVS-" + h.toString(36).toUpperCase().slice(-5); }
  function outbound(u) { try { var x = new URL(u); x.searchParams.set("utm_source", S_UTM); x.searchParams.set("utm_medium", "directory"); return x.toString(); } catch (e) { return u; } }
  function liveOffer(o) { if (!o || !o.title) return null; var d = parse(o.expires); return !d || d >= today ? o : null; }
  // One photo per city for home page headline cards (assets/img/cities/, credits on legal.html#photos)
  var CITY_PHOTOS = ["bermuda-dunes", "palm-springs", "desert-hot-springs", "cathedral-city", "rancho-mirage", "palm-desert", "indian-wells", "la-quinta", "indio", "coachella", "thousand-palms", "thermal", "mecca"];
  function cityPhoto(city) { var s = String(city || "").toLowerCase().replace(/[^a-z]+/g, "-"); return CITY_PHOTOS.indexOf(s) > -1 ? s : "valley-wide"; }
  function link(url, label) {
    if (!url) return "";
    var outside = /^https?:/i.test(url);
    return '<a class="card-link" href="' + esc(outside ? url : ROOT + url) + '"' + (outside ? ' target="_blank" rel="noopener"' : '') + '>' + label + ' &rarr;</a>';
  }

  var events = (D.events || []).concat(D.feedEvents || []).map(nextWeekly).filter(function (e) { var d = e && parse(e.endDate || e.date); return d && d >= today; })
    .sort(function (a, b) { return parse(a.date) - parse(b.date); });
  var deals = (D.deals || []).filter(function (x) { var d = parse(x.expires); return !d || d >= today; });
  var news = (D.news || []).concat(D.headlines || []).sort(function (a, b) { return parse(b.date) - parse(a.date); });
  var directory = (D.directory || []).slice().sort(function (a, b) { return ((b.premium || b.featured) ? 1 : 0) - ((a.premium || a.featured) ? 1 : 0) || (b.adSize || 0) - (a.adSize || 0) || (a.sample ? 1 : 0) - (b.sample ? 1 : 0) || a.name.localeCompare(b.name); });

  // Card art: Premium listings show their own photo or ad; everyone else gets a category icon (Lucide-style strokes).
  var ICONS = {
    "Restaurants": '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    "Home services": '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    "Health and beauty": '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
    "Fitness": '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
    "Legal": '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z"/>',
    "Professional services": '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
    "Pets": '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>',
    "Outdoors": '<path d="m8 3 4 8 5-5 5 15H2L8 3Z"/>',
    "Recreation": '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>',
    "Attractions": '<path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6Z"/>',
    "Community": '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7Z"/>',
    "Shopping": '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    "Automotive": '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'
  };
  // Service-level icons win over the category icon.
  var SERVICE_ICONS = {
    "Bowling": '<circle cx="9" cy="14" r="7"/><circle cx="7" cy="11.5" r=".8"/><circle cx="10" cy="11" r=".8"/><circle cx="8.8" cy="13.6" r=".8"/><path d="M18 3c1.3 0 2 1 2 2.2 0 .8-.6 1.4-.6 2.3 0 1.1 1.6 2.4 1.6 5.5 0 3.5-1.2 8-3 8s-3-4.5-3-8c0-3.1 1.6-4.4 1.6-5.5 0-.9-.6-1.5-.6-2.3C16 4 16.7 3 18 3Z"/>',
    "Skate parks": '<path d="M3 9.5h18M4.5 9.5c0 1.5 1 2.5 2.5 2.5h10c1.5 0 2.5-1 2.5-2.5"/><circle cx="7.5" cy="16" r="2"/><circle cx="16.5" cy="16" r="2"/>',
    "Disc golf": '<path d="M5 6h14M6 6l1.5 6h9L18 6M12 12v9M8 21h8M7.5 9h9"/>',
    "Swimming & water parks": '<path d="M2 20c2 0 2.5-1.5 5-1.5S10 20 12 20s2.5-1.5 5-1.5 3 1.5 5 1.5"/><path d="M3 15.5C3 9 7.5 4 13.5 4 17.6 4 20 6.4 20 9c0 2.3-1.8 4-4 4-1.9 0-3.2-1.3-3.2-2.9 0-1.2.8-2.1 1.9-2.1"/>'
  };
  var STORE = '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v12h16V9"/><path d="M3 9h18"/><path d="M9 21v-6h6v6"/>';
  // Feature pills (dog parks and other public places): ["Fenced", "Shade", ...]
  function featPills(list) {
    return list && list.length ? '<ul class="feat-pills" aria-label="Features">' + list.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join("") + '</ul>' : '';
  }
  // Save (heart) button; assets/auth.js wires it to the visitor's account.
  function favBtn(key, label) {
    return '<button type="button" class="fav" data-fav="' + esc(key) + '" aria-pressed="false" aria-label="Save ' + esc(label) + '"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.4-9.3C1.4 8.3 3.2 4.8 6.6 4.5c2-.2 3.7.9 5.4 2.9 1.7-2 3.4-3.1 5.4-2.9 3.4.3 5.2 3.8 4 6.7-1.9 4.7-9.4 9.3-9.4 9.3Z"/></svg></button>';
  }
  function cardArt(b, prem) {
    var img = prem && (b.image || (b.gallery || [])[0]);
    if (img) return '<img class="card-img" src="' + ROOT + esc(img) + '" alt="' + esc(b.imageAlt || (b.image ? b.name + " ad" : "Photo from " + b.name)) + '" loading="lazy" width="640" height="360">';
    return '<span class="cat-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (SERVICE_ICONS[b.service] || ICONS[b.category] || STORE) + '</svg></span>';
  }

  // "List your business" reminder after every 3rd category group on the full directory (not after the last; the page already ends with one).
  function eventBand() {
    return '<div class="biz-band list-band"><p><strong>Got an event coming up?</strong><br>Send it in. Listing it here is free.</p><a class="btn" href="' + ROOT + 'submit?type=event#form">Submit it</a></div>';
  }
  function listBand(i, n) {
    return (i + 1) % 3 === 0 && i < n - 1 ? '<div class="biz-band list-band"><p><strong>Got a business to list?</strong><br>Send it in. Listing it here is free.</p><a class="btn" href="' + ROOT + 'submit?plan=basic#form">Submit it</a></div>' : '';
  }

  var R = {
    event: function (e) {
      var d = parse(e.date);
      return '<article class="card event">' + sample(e) + favBtn("event:" + eventSlug(e), e.title) +
        '<div class="date-tile"><span>' + MONTHS[d.getMonth()] + '</span><b>' + d.getDate() + '</b><span>' + (e.endDate ? 'to ' + (parse(e.endDate).getMonth() === d.getMonth() ? '' : MONTHS[parse(e.endDate).getMonth()] + ' ') + parse(e.endDate).getDate() : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]) + '</span></div>' +
        '<div style="display:grid;gap:6px"><span class="meta">' + esc(e.city) + (e.recurring ? ' &middot; ' + esc(e.recurring) : '') + (e.time ? ' &middot; ' + esc(e.time) : '') + '</span>' +
        // Pulled events (feed: true) have no page here; they link to the source's own page.
        '<h3><a href="' + (e.feed ? esc(e.url) + '" target="_blank" rel="noopener' : ROOT + 'event/' + eventSlug(e) + '/') + '" style="color:inherit;text-decoration:none">' + esc(e.title) + '</a></h3><p>' + esc(e.venue) + (e.price ? ' &middot; ' + esc(e.price) : '') + '</p>' +
        (e.description ? '<p class="ev-desc">' + esc(e.description) + '</p>' : '') +
        (e.category ? '<span class="tag">' + esc(e.category) + '</span>' : '') +
        (e.feed ? '<a class="card-link" href="' + esc(e.url) + '" target="_blank" rel="noopener">Details at ' + esc(e.source) + ' &rarr;</a>' : '<a class="card-link" href="' + ROOT + 'event/' + eventSlug(e) + '/">Event details &rarr;</a>') + calLinks(e) + '</div></article>';
    },
    eventRow: function (e) {
      var d = parse(e.date), href = e.feed ? esc(e.url) + '" target="_blank" rel="noopener' : ROOT + 'event/' + eventSlug(e) + '/';
      return '<li><a href="' + href + '"><span class="hp-date"><small>' + ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()] + '</small><b>' + d.getDate() + '</b></span>' +
        '<span class="hp-txt"><b>' + esc(e.title) + '</b><small>' + esc(e.city) + (e.time ? ' &middot; ' + esc(e.time) : '') + '</small></span></a></li>';
    },
    deal: function (x) {
      var d = parse(x.expires), key = dealKey(x);
      return '<article class="card deal" data-deal="' + esc(key) + '">' + sample(x) + '<span class="meta">' + esc(x.business) + ' &middot; ' + esc(x.city) + '</span>' +
        '<div class="offer">' + esc(x.offer) + '</div><p>' + esc(x.details) + '</p>' +
        '<span class="meta">' + (x.when ? esc(x.when) : d ? 'Good through ' + fmt(d) : 'Ongoing') + '</span>' +
        (x.cta ? link(x.url, x.cta) : '<button type="button" class="card-link claim-btn" data-claim="' + esc(key) + '">Claim this deal &rarr;<span class="claimed-check" aria-hidden="true">&#10003; Claimed</span></button>') + '</article>';
    },
    news: function (n, opt) {
      var d = parse(n.date);
      if (n.feed) return '<article class="card story headline">' + (opt && opt.img ? '<img class="headline-img" src="' + ROOT + 'assets/img/cities/' + cityPhoto(n.city) + '.jpg" alt="' + esc(n.city ? n.city + ", Coachella Valley" : "Coachella Valley") + '" loading="lazy" width="800" height="450">' : '') + '<span class="meta">' + esc(n.city) + (d ? ' &middot; ' + fmt(d) : '') + '</span>' +
        '<h3><a href="' + esc(n.url) + '" target="_blank" rel="noopener nofollow">' + esc(n.title) + '</a></h3>' +
        '<a class="card-link" href="' + esc(n.url) + '" target="_blank" rel="noopener nofollow">Read it at ' + esc(n.source) + ' &rarr;</a></article>';
      return '<article class="card story">' + sample(n) + '<span class="meta">' + esc(n.city) + (d ? ' &middot; ' + fmt(d) : '') + '</span>' +
        '<h3>' + esc(n.title) + '</h3><p>' + esc(n.summary) + '</p>' +
        (n.source ? '<span class="meta">Source: ' + esc(n.source) + '</span>' : '') + link(n.url, "Read more") + '</article>';
    },
    directory: function (b) {
      var slug = !b.sample && slugOf(b);
      var name = slug ? '<a href="' + ROOT + 'business/' + slug + '/" data-track="profile-link" style="color:inherit;text-decoration:none">' + esc(b.name) + '</a>' : esc(b.name);
      var prem = b.premium || b.featured, off = prem && liveOffer(b.offer);
      return '<article class="card' + (prem ? ' featured' : '') + '"' + (slug ? ' data-biz="' + slug + '"' : '') + '>' + sample(b) + (slug ? favBtn("biz:" + slug, b.name) : '') + cardArt(b, prem) + '<span class="meta">' + esc(b.service || b.category) + ' &middot; ' + esc(b.city) + '</span>' +
        '<h3>' + name + '</h3>' + (b.claimed && !b.public ? '<span class="verified" title="The owner has claimed this listing and keeps it up to date">&#10003; Verified by owner</span>' : '') +
        (slug && (prem || b.postcard) && b.googlePlaceId ? '<span class="card-rating" data-card-rating="' + slug + '" hidden></span>' : '') + '<p>' + esc(b.blurb) + '</p>' + (b.courts && b.size ? '<p class="hh"><b>Courts:</b> ' + esc(b.size) + '</p>' : '') + (b.trail && b.trail.summary ? '<p class="hh"><b>Trail:</b> ' + esc(b.trail.summary) + '</p>' : '') + featPills(b.features) + (b.happyHour ? '<p class="hh"><b>Happy hour:</b> ' + esc(b.happyHour) + '</p>' : '') +
        (b.postcard ? '<span class="tag tag-sponsor" title="This business pays to advertise on the Spotlight postcard">Sponsor &middot; On the Spotlight postcard</span>' : prem ? '<span class="tag">Premium listing</span>' : '') +
        (off ? '<div class="offer-box"><b>' + esc(off.title) + '</b>' + (off.details ? '<span>' + esc(off.details) + '</span>' : '') + '</div>' : '') +
        (slug ? '<a class="card-link" href="' + ROOT + 'business/' + slug + '/">View profile &rarr;</a>' : '') + '</article>';
    }
  };

  var SETS = { events: events, deals: deals, news: news, directory: directory };
  var TYPE = { events: "event", deals: "deal", news: "news", directory: "directory" };

  // data-mix="valley" (home page): up to MIX_SPONSORS postcard advertisers first (labeled Sponsor, a different few each
  // day), then free listings: one business from each town, biggest first, each a different everyday trade where the town
  // has it, so the home page reads valley-wide and isn't all paid placements.
  var MIX_SPONSORS = 3;
  var MIX_SERVICES = ["Mexican restaurants", "Pool service", "Plumbing", "Dentists", "Gyms", "Electrical", "Heating and air conditioning", "American restaurants", "Landscaping"];
  function valleyMix(items, limit) {
    var ads = items.filter(function (b) { return b.postcard; }), start = ads.length ? Math.floor(today / 864e5) % ads.length : 0;
    var out = ads.slice(start).concat(ads.slice(0, start)).slice(0, MIX_SPONSORS), usedSvc = {}, counts = {};
    items.forEach(function (b) { if (!b.public && !b.postcard) counts[b.city] = (counts[b.city] || 0) + 1; });
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); }).forEach(function (c) {
      if (out.length >= limit) return;
      var here = items.filter(function (b) { return b.city === c && !b.public && !b.postcard; }), pick = null;
      for (var i = 0; i < MIX_SERVICES.length && !pick; i++) {
        if (usedSvc[MIX_SERVICES[i]]) continue;
        for (var j = 0; j < here.length; j++) if (here[j].service === MIX_SERVICES[i]) { pick = here[j]; usedSvc[MIX_SERVICES[i]] = 1; break; }
      }
      out.push(pick || here[0]);
    });
    return out.slice(0, limit);
  }

  // data-fill="happyHour" data-min="4" (home deals): when there are fewer deals than the minimum, top up with happy hours
  // shown as deal cards. One per town, skipping towns and businesses that already have a deal; the starting point moves
  // each day so every happy hour gets its turn.
  function withHappyHours(items, min) {
    if (items.length >= min) return items;
    var busy = {}, towns = {}, out = items.slice();
    items.forEach(function (x) { busy[x.business] = 1; towns[x.city] = 1; });
    var pool = directory.filter(function (b) { return b.happyHour && !busy[b.name]; });
    if (!pool.length) return out;
    var start = Math.floor(today / 864e5) % pool.length;
    pool = pool.slice(start).concat(pool.slice(0, start));
    [true, false].forEach(function (oneTown) {
      pool.forEach(function (b) {
        if (out.length >= min || busy[b.name] || (oneTown && towns[b.city])) return;
        busy[b.name] = towns[b.city] = 1;
        out.push({ offer: "Happy hour", business: b.name, city: b.city, details: b.happyHour, url: "business/" + slugOf(b) + "/", cta: "View profile" });
      });
    });
    return out;
  }

  // Date window for the events "When" filter: [from, to] as YYYY-MM-DD, or null for any date.
  function windowFor(v) {
    if (!v) return null;
    var a = new Date(today), b = new Date(today), dow = today.getDay();
    if (v === "weekend") { if (dow >= 1 && dow <= 4) a.setDate(a.getDate() + (5 - dow)); b = new Date(a); b.setDate(a.getDate() + (7 - a.getDay()) % 7); }
    else if (v === "week") b.setDate(b.getDate() + 6);
    else if (v === "month") b = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    else if (v === "after-weekend") { var wk = windowFor("weekend"); a = parse(wk[1]); a.setDate(a.getDate() + 1); return [iso(a), "9999-12-31"]; }
    return [iso(a), iso(b)];
  }
  function inWindow(e, w) {
    if (!w) return true;
    if (e.dates) return e.dates.some(function (d) { return d >= w[0] && d <= w[1]; });
    return e.date <= w[1] && (e.endDate || e.date) >= w[0];
  }

  var TAG_RX = { halloween: /hallowe|trunk.or.treat|haunt|spooktacular|howl-o-ween|d[ií]a de (los )?muertos/i, holidays: /christmas|holiday|tree lighting|festival of lights|wildlights|magic of lights|santa|turkey trot|thanksgiving|nutcracker|hanukkah|menorah|new year.s eve/i };
  // Small blocks: <div data-list="events" data-limit="4"></div>. Optional data-when="weekend" (events only; falls back to upcoming if empty).
  // attr(name) reads the block's attributes; tools/build-seo.js calls this too, so the HTML and the browser show the same cards.
  function pickList(key, attr) {
    var limit = +attr("data-limit") || 999;
    var per = attr("data-per"), seen = {}, inCity = attr("data-city"), has = attr("data-has");
    if (attr("data-mix") === "valley") return valleyMix(SETS[key], limit);
    if (attr("data-fill") === "happyHour") return withHappyHours(SETS[key].slice(0, limit), +attr("data-min") || 0);
    // data-per="city": only the newest item from each city (the lists are already newest first). data-has="happyHour": only items with that field.
    var items = SETS[key].filter(function (x) { if (inCity && x.city !== inCity) return false; if (has && !x[has]) return false; if (!per) return true; var v = x[per] || ""; if (seen[v]) return false; seen[v] = 1; return true; });
    // data-tag="halloween": only events tagged that way (or, for feed events, a matching title). data-on="YYYY-MM-DD": only that day, no fallback.
    var tag = attr("data-tag"), on = attr("data-on");
    if (tag) items = items.filter(function (x) { return (x.tags || []).indexOf(tag) > -1 || (TAG_RX[tag] && x.feed && TAG_RX[tag].test(x.title || "")); });
    if (on) return items.filter(function (x) { return inWindow(x, [on, on]); }).slice(0, limit);
    var w = windowFor(attr("data-when"));
    // "after-weekend" goes by each event's next date, so a weekly market showing this Saturday isn't repeated under "Coming up".
    var after = attr("data-when") === "after-weekend";
    if (w) { var inW = items.filter(function (x) { return after ? x.date >= w[0] : inWindow(x, w); }); if (inW.length) items = inW; }
    return items.slice(0, limit);
  }

  /* PRERENDER-END: tools/build-seo.js runs everything above this line at build time to put the same cards in the HTML. */
  // Shared with assets/auth.js (favorites page) and used to load it on every page.
  window.CVS_RENDER = { R: R, events: events, directory: directory, slugOf: slugOf, eventSlug: eventSlug, root: ROOT };
  (function () { var m = document.createElement("script"); m.type = "module"; m.src = ROOT + "assets/auth.js"; document.head.appendChild(m); })();

  // Claim This Deal: turns a deal card from plain text into a one-tap digital coupon (redemption code,
  // text/email-to-self, call button) instead of sending the visitor straight off the site. Claims are
  // remembered locally (so the card shows "Claimed") and logged as a gtag conversion so advertisers can
  // see real redemption counts, not just impressions.
  var dealsByKey = {}; deals.forEach(function (x) { dealsByKey[dealKey(x)] = x; });
  function claimedSet() { try { return JSON.parse(localStorage.getItem("cvs_claims") || "[]"); } catch (e) { return []; } }
  function markClaimed(key) { try { var s = claimedSet(); if (s.indexOf(key) < 0) { s.push(key); localStorage.setItem("cvs_claims", JSON.stringify(s)); } } catch (e) {} }
  function paintClaimed() { var s = claimedSet(); document.querySelectorAll("[data-deal]").forEach(function (el) { if (s.indexOf(el.getAttribute("data-deal")) > -1) el.classList.add("claimed"); }); }
  function phoneIn(s) { var m = String(s || "").match(/\(\d{3}\)\s?\d{3}-\d{4}/); return m ? m[0] : ""; }

  function closeDealModal() { var o = document.querySelector(".deal-modal-backdrop"); if (!o) return; o.remove(); if (o._return) o._return.focus(); document.removeEventListener("keydown", escClose); }
  function escClose(e) { if (e.key === "Escape") closeDealModal(); }

  // Paid listings (Premium or on the postcard) can collect leads: the "Let <business> contact me" box only shows for them.
  // Profile pages don't load data/directory.js, so build-profiles.js puts what we need on <body data-...>.
  function bizBySlug(slug) {
    if (!slug) return null;
    var hit = directory.filter(function (b) { return b.slug === slug && !b.sample; })[0]; if (hit) return hit;
    var bd = document.body, a = function (k) { return bd.getAttribute("data-" + k) || ""; };
    return a("profile") === slug && a("name") ? { slug: slug, name: a("name"), city: a("city"), phone: a("phone"), image: a("ad"), postcard: !!a("paid") } : null;
  }
  function isPaid(b) { return !!(b && (b.premium || b.featured || b.postcard)); }

  // "Email me this" form (2026-11-21). The tracker emails them the ad/deal through Resend. Both boxes start unticked:
  // share = OK for the business to contact them (a lead, alerted to the business); list = our own local deals list.
  function optinForm(biz, paid, isDeal) {
    return '<form class="optin" novalidate>' +
      '<label class="optin-label" for="op-email">' + (isDeal ? "Email me this deal" : "Email me this ad") + '</label>' +
      '<div class="optin-row"><input id="op-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com" required><button type="submit" class="btn">Send it</button></div>' +
      (paid ? '<label class="optin-check"><input type="checkbox" name="share"> Let ' + esc(biz) + ' contact me about this offer</label>' : '') +
      '<label class="optin-check"><input type="checkbox" name="list"> Send me local deals from ' + esc(S_NAME) + '</label>' +
      '<input class="optin-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<p class="optin-msg" role="status" aria-live="polite"></p>' +
      '<p class="optin-fine">We only email you what you asked for. Unsubscribe anytime. <a href="' + absUrl("legal#ad-emails") + '">Privacy</a></p></form>';
  }
  function wireOptin(o, slug, src, mailtoHref, onDone) {
    var f = o.querySelector(".optin"); if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var em = f.email.value.trim(), msg = f.querySelector(".optin-msg"), b = f.querySelector("button");
      if (!/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(em)) { msg.className = "optin-msg is-err"; msg.textContent = "Please check your email address."; f.email.focus(); return; }
      b.disabled = true; b.textContent = "Sending…"; msg.className = "optin-msg"; msg.textContent = "";
      var body = { b: slug, email: em, share: !!(f.share && f.share.checked), list: f.list.checked, src: src, website: f.website.value };
      var mail = mailFor(slug); if (mail) body.m = mail;
      fetch(TRACK_BASE + "/optin", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "That didn't go through."); return d; }); })
        .then(function (d) {
          mailTodd(d.notice);
          if (onDone) onDone(d);
          if (!window.CVS_NOTRACK && window.gtag) window.gtag("event", "optin", { business: slug, lead: !!d.lead, list: body.list });
          f.innerHTML = d.emailed
            ? '<p class="optin-done"><b>Sent to ' + esc(em) + '.</b> Check your inbox (and spam, just in case).' + (d.lead ? " They may reach out about the offer." : "") + '</p>'
            : '<p class="optin-done"><b>Saved.</b> ' + (d.lead ? "They may reach out about the offer. " : "") + '<a href="' + mailtoHref.replace(/^mailto:\?/, "mailto:" + encodeURIComponent(em) + "?") + '">Tap here to email it to yourself</a>.</p>';
        })
        .catch(function (err) { b.disabled = false; b.textContent = "Send it"; msg.className = "optin-msg is-err"; msg.innerHTML = esc(err.message || "That didn't go through.") + ' <a href="' + mailtoHref + '">Email it to yourself instead</a>.'; });
    });
  }
  // "Send to a neighbor": the phone's share sheet, or copy the link on a computer. Shared links open the same ticket.
  // Full address of a site page (profile pages use <base href="../../">, other pages use ROOT, so resolve against both).
  function absUrl(path) { try { return new URL(ROOT + path, document.baseURI).href; } catch (e) { return location.origin + "/" + path; } }
  function shareBtn(slug, biz, offer) { return slug ? '<button type="button" class="btn btn-ghost" data-share-biz="' + esc(slug) + '" data-share-text="' + esc(offer ? offer + " at " + biz : biz) + '">Send to a neighbor</button>' : ""; }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-share-biz]"); if (!b) return;
    var slug = b.getAttribute("data-share-biz"), sm = mailFor(slug), url = absUrl("business/" + slug + "/?from=share" + (sm ? "&m=" + encodeURIComponent(sm) : "")), txt = "Thought you could use this: " + b.getAttribute("data-share-text");
    track(slug, "share");
    if (navigator.share) { navigator.share({ title: S_NAME, text: txt, url: url }).catch(function () {}); return; }
    var done = function () { b.textContent = "Link copied. Paste it to a neighbor"; setTimeout(function () { b.textContent = "Send to a neighbor"; }, 2600); };
    if (navigator.clipboard) navigator.clipboard.writeText(txt + " " + url).then(done, function () { location.href = "sms:?&body=" + encodeURIComponent(txt + " " + url); });
    else location.href = "sms:?&body=" + encodeURIComponent(txt + " " + url);
  });

  function openModal(html, trigger) {
    var o = document.createElement("div"); o.className = "deal-modal-backdrop"; o._return = trigger;
    o.innerHTML = '<div class="deal-modal" role="dialog" aria-modal="true" aria-labelledby="dm-title"><button type="button" class="deal-modal-close" aria-label="Close">&times;</button>' + html + '</div>';
    document.body.appendChild(o);
    o.querySelector(".deal-modal-close").focus();
    document.addEventListener("keydown", escClose);
    o.addEventListener("click", function (e) { if (e.target === o || e.target.closest(".deal-modal-close")) closeDealModal(); });
    return o;
  }

  // auto: opened for them after a postcard QR scan or a shared link. That only counts as a claim once they act (text, email, call, send).
  function openDealModal(x, trigger, auto, src) {
    // One code per business (from its slug when known), so the owner has a single code to tally at the counter.
    var key = dealKey(x), code = claimCode(x.slug || key), d = parse(x.expires);
    var phone = phoneIn(x.details) || x.phone || "", tel = phone.replace(/[^\d]/g, "");
    var body = x.offer + " at " + x.business + " (" + x.details + "). Code " + code + ". " + absUrl("deals");
    var mailto = "mailto:?subject=" + encodeURIComponent("Your " + S_NAME + " deal") + "&body=" + encodeURIComponent(body);
    var claimSlug = x.slug || (directory.filter(function (b) { return b.name === x.business && !b.sample; })[0] || {}).slug;
    var o = openModal(
      '<div class="deal-modal-ticket"><span class="meta">' + esc(x.business) + ' &middot; ' + esc(x.city) + '</span>' +
      '<h3 id="dm-title">' + esc(x.offer) + '</h3><p>' + esc(x.details) + '</p>' +
      '<div class="deal-code"><span>Show this to redeem</span><b>' + code + '</b></div>' +
      '<span class="meta">' + (d ? 'Good through ' + fmt(d) : 'Ongoing') + '</span></div>' +
      (claimSlug ? optinForm(x.business, isPaid(bizBySlug(claimSlug)), true) : '') +
      '<div class="deal-modal-actions">' +
      '<a class="btn' + (claimSlug ? ' btn-ghost' : '') + '" href="sms:?&body=' + encodeURIComponent(body) + '">Text me this deal</a>' +
      (claimSlug ? '' : '<a class="btn btn-ghost" href="' + mailto + '">Email it to me</a>') +
      shareBtn(claimSlug, x.business, x.offer) +
      (tel ? '<a class="btn btn-ghost" href="tel:' + tel + '">Call ' + esc(phone) + '</a>' : '') +
      (x.url ? '<a class="btn btn-ghost" href="' + esc(/^https?:/i.test(x.url) ? x.url : ROOT + x.url) + '">View business &rarr;</a>' : '') +
      '</div>', trigger);
    markClaimed(key); paintClaimed();
    // Counted per business so owners see "Deals claimed" on their dashboard (tracker event "claim").
    var claimed = false, claimOnce = function () { if (!claimed) { claimed = true; track(claimSlug, "claim"); if (!window.CVS_NOTRACK && window.gtag) window.gtag("event", "deal_claim", { business: x.business, offer: x.offer }); } };
    if (!auto) claimOnce();
    else o.querySelector(".deal-modal-actions").addEventListener("click", function (e) { if (e.target.closest("a, button")) claimOnce(); });
    if (claimSlug) wireOptin(o, claimSlug, src || (auto ? "qr" : "deal"), mailto, claimOnce);
  }

  // A postcard scan (or shared link) for a business with no deal: show their ad with the same "Email me this ad" form.
  function openAdModal(b, src) {
    var page = absUrl("business/" + b.slug + "/"), tel = String(b.phone || "").replace(/[^\d]/g, "");
    var mailto = "mailto:?subject=" + encodeURIComponent(b.name + " (" + S_NAME + ")") + "&body=" + encodeURIComponent(b.name + (b.phone ? ", " + b.phone : "") + ". " + page);
    var o = openModal(
      '<div class="deal-modal-ticket"><span class="meta">' + esc(b.name) + (b.city ? ' &middot; ' + esc(b.city) : '') + '</span>' +
      '<h3 id="dm-title">Save this ad for later</h3>' +
      (b.image ? '<img class="deal-modal-ad" src="' + esc(ROOT + b.image) + '" alt="' + esc(b.imageAlt || b.name + " ad") + '">' : '') + '</div>' +
      optinForm(b.name, isPaid(b), false) +
      '<div class="deal-modal-actions">' + shareBtn(b.slug, b.name, "") +
      (tel ? '<a class="btn btn-ghost" href="tel:' + tel + '" data-track="call">Call ' + esc(b.phone) + '</a>' : '') +
      '<button type="button" class="btn btn-ghost" data-close-modal>See their page</button></div>', null);
    o.querySelector("[data-close-modal]").addEventListener("click", closeDealModal);
    wireOptin(o, b.slug, src, mailto);
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-claim]");
    if (!btn) return;
    var x = dealsByKey[btn.getAttribute("data-claim")];
    if (x) openDealModal(x, btn);
  });
  // Profile pages: the Deals card's "Claim this deal" (tools/build-profiles.js puts the deal in data- attributes).
  function profileDeal(el) { var a = function (k) { return el.getAttribute("data-" + k) || ""; }; return { slug: a("slug"), business: a("business"), city: a("city"), offer: a("offer"), details: a("details"), expires: a("expires"), phone: a("phone"), url: "" }; }
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-claim-offer]"); if (b) openDealModal(profileDeal(b), b); });
  // Arrived from a postcard QR code (s.html sends ?from=qr) or a "Send to a neighbor" link (?from=share):
  // open their deal ticket right away, or their ad with "Email me this ad" when they have no deal.
  var fromM = location.search.match(/[?&]from=(qr|share)\b/);
  if (fromM) {
    var qrDeal = document.querySelector("[data-claim-offer]"), qrBiz = bizBySlug(document.body.getAttribute("data-profile"));
    // Postcard scans always show the ad they scanned, never the deal ticket (Todd, 2026-11-26). Shared links still open the deal.
    if (fromM[1] === "qr" && qrBiz) qrDeal = null;
    setTimeout(function () { if (qrDeal) openDealModal(profileDeal(qrDeal), qrDeal, true, fromM[1]); else if (qrBiz) openAdModal(qrBiz, fromM[1]); }, 350);
    // Phones and tablets only, same rule as s.html (2026-12-03): email link scanners were inflating qr_scan.
    var handheld = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (fromM[1] === "qr" && handheld && !window.CVS_NOTRACK && window.gtag) window.gtag("event", "qr_scan", { business: document.body.getAttribute("data-profile") || "" });
  }

  function text(item) { return Object.keys(item).map(function (k) { return typeof item[k] === "string" ? item[k] : ""; }).join(" ").toLowerCase(); }

  // Live counts: <span data-count="directory"></span> (pre-filled by tools/build-seo.js too).
  // data-count="businesses" leaves out public places (parks, libraries, trails), so "N local businesses" is true.
  document.querySelectorAll("[data-count]").forEach(function (el) { var k = el.getAttribute("data-count"), s = k === "businesses" ? directory.filter(function (x) { return !x.public; }) : SETS[k]; if (s) el.textContent = s.filter(function (x) { return !x.sample; }).length; });

  document.querySelectorAll("[data-list]").forEach(function (el) {
    var key = el.getAttribute("data-list"), items = pickList(key, function (n) { return el.getAttribute(n); });
    var opt = { img: el.hasAttribute("data-img") }, view = el.getAttribute("data-view") === "row" ? TYPE[key] + "Row" : TYPE[key];
    el.innerHTML = items.length ? items.map(function (x) { return R[view](x, opt); }).join("") : '<div class="empty">Nothing here yet. Check back soon.</div>';
    // data-hide-empty: drop the whole section when there's nothing to show (city pages).
    if (!items.length && el.hasAttribute("data-hide-empty")) { var sec = el.closest("section"); if (sec) sec.hidden = true; }
  });
  paintClaimed();

  // Curated directory filters for links like directory?find=breakfast (the home page "now" button).
  // Precise, unlike a word search: "breakfast" as a word also hits a club's "Prayer Breakfast".
  var FIND = {
    breakfast: { label: "Coffee &amp; breakfast spots", test: function (x) {
      if (x.public) return false;
      if (/^(Cafes and delis|Bakeries)$/.test(x.service || "")) return true;
      return (x.category === "Restaurants") && /\b(breakfast|brunch|coffee|espresso|bagels?|pancakes?|waffles?|diner)\b/i.test([x.name, x.service, x.blurb].join(" "));
    } },
    // Lunch: restaurants, cafes and delis, minus the places that clearly don't do lunch (steakhouses, bars,
    // dessert bakeries, "dinner nightly", or posted hours that never open before 3 PM).
    lunch: { label: "Lunch spots", test: function (x) {
      if (x.public) return false;
      var t = [x.name, x.service, x.blurb].join(" ");
      if (x.service === "Bakeries") return /\b(deli|sandwich(es)?|lunch)\b/i.test(t);
      if (x.category !== "Restaurants" || /^(Steakhouses|Bars and nightclubs)$/.test(x.service || "")) return false;
      if (/steak ?house|dinner nightly|dinner only|nightly from/i.test(t + " " + (x.hours || ""))) return false;
      if (/\bdinners?\b/i.test(t) && !/\b(lunch|breakfast|brunch|all day|sandwich(es)?|tacos?|burgers?)\b/i.test(t)) return false;
      if (x.hours && !/\b(1[01]|[5-9])(:\d\d)? ?AM\b|\b12(:\d\d)? ?PM\b/i.test(x.hours)) return false;
      return true;
    } }
  };
  window.CVS_FIND = FIND;

  // Full list pages with filters: <div data-browse="events"></div>
  var browse = document.querySelector("[data-browse]");
  if (browse) {
    var key = browse.getAttribute("data-browse"), all = SETS[key];
    // The page's own placeholder (what's inside data-browse) shows when the list has nothing at all, and the filters hide.
    var emptyHtml = browse.innerHTML;
    if (!all.length) { var fl = document.querySelector(".filters"); if (fl) fl.style.display = "none"; }
    var q = document.getElementById("f-q"), city = document.getElementById("f-city"), cat = document.getElementById("f-cat"), when = document.getElementById("f-when");
    function fill(sel, field) {
      if (!sel) return;
      var vals = all.map(function (x) { return x[field]; }).filter(Boolean);
      vals.filter(function (v, i) { return vals.indexOf(v) === i; }).sort().forEach(function (v) {
        var o = document.createElement("option"); o.value = v; o.textContent = v; sel.appendChild(o);
      });
    }
    fill(city, "city"); fill(cat, "category");
    // Happy hours is an extra group: any listing with a happyHour shows there as well as in its own category.
    if (cat && key === "directory" && all.some(function (x) { return x.happyHour; })) { var hho = document.createElement("option"); hho.value = hho.textContent = "Happy hours"; cat.appendChild(hho); }
    var params = new URLSearchParams(location.search);
    if (q && params.get("q")) q.value = params.get("q");
    if (cat && params.get("category")) cat.value = params.get("category");
    if (city && params.get("city")) city.value = params.get("city");
    if (when && params.get("when")) when.value = params.get("when");
    var finder = key === "directory" ? FIND[params.get("find")] : null;
    function draw() {
      var term = q ? q.value.trim().toLowerCase() : "", w = when ? windowFor(when.value) : null;
      var items = all.filter(function (x) {
        return (!term || text(x).indexOf(term) > -1) && (!city || !city.value || x.city === city.value) && (!cat || !cat.value || x.category === cat.value || (cat.value === "Happy hours" && x.happyHour)) && inWindow(x, w) && (!finder || finder.test(x));
      });
      if (!items.length) { browse.innerHTML = all.length ? '<div class="empty">No matches. Try a different city or search word.</div>' : emptyHtml; return; }
      if (key === "events") {
        var html = "", last = "";
        items.forEach(function (e, i) {
          var d = parse(e.date), m = MONTHS_LONG[d.getMonth()] + " " + d.getFullYear();
          if (m !== last) { html += (last ? "</div>" : "") + '<h2 class="month-head"><span class="stripe-mini"></span>' + m + '</h2><div class="grid-2">'; last = m; }
          html += R.event(e);
          // "Send it in" band after every 12 events, so it shows up without scrolling to the bottom
          if ((i + 1) % 12 === 0 && i < items.length - 1) html += '</div>' + eventBand() + '<div class="grid-2">';
        });
        browse.innerHTML = html + "</div>";
      } else if (key === "directory") {
        // With "All categories": postcard advertisers get their own Featured section on top,
        // then everyone else grouped by category, A to Z (each group keeps the usual order).
        // Arrived looking for something specific (curated find or a search word): one plain list,
        // advertisers and Premium still first by the usual sort, but no sponsor band or category headers.
        if (finder || (q && q.value.trim()) || (cat && cat.value)) {
          browse.innerHTML = '<div class="grid">' + items.map(R.directory).join("") + '</div>';
          return;
        }
        var allCats = !cat || !cat.value;
        var feat = allCats ? items.filter(function (b) { return b.postcard; }) : [];
        var groups = {}, names = [];
        items.forEach(function (b) { if (allCats && b.postcard) return; var c = b.category || "Other"; if (!groups[c]) { groups[c] = []; names.push(c); } groups[c].push(b); });
        var hhList = items.filter(function (b) { return b.happyHour; });
        if (allCats && hhList.length) { groups["Happy hours"] = hhList; names.push("Happy hours"); }
        if (cat && cat.value === "Happy hours") { groups = { "Happy hours": hhList }; names = ["Happy hours"]; }
        names.sort();
        var anchor = function (c) { return "cat-" + c.toLowerCase().replace(/[^a-z0-9]+/g, "-"); };
        var head = function (id, label, n) { return '<h2 class="month-head" id="' + id + '"><span class="stripe-mini"></span>' + esc(label) + ' <span class="cat-count">' + n + '</span></h2>'; };
        var jumps = (feat.length ? ['<a href="#cat-featured">Featured (' + feat.length + ')</a>'] : []).concat(names.map(function (c) { return '<a href="#' + anchor(c) + '">' + esc(c) + ' (' + groups[c].length + ')</a>'; }));
        browse.innerHTML = (jumps.length > 1 ? '<p class="cat-jump">' + jumps.join("") + '</p>' : '') +
          (feat.length ? '<section class="featured-band">' + head("cat-featured", "Featured sponsors", feat.length) + '<p class="featured-note">These local businesses pay to advertise on the current Spotlight postcard. Everyone else below is listed free.</p><div class="grid">' + feat.map(R.directory).join("") + '</div></section>' : '') +
          names.map(function (c, i) { return head(anchor(c), c, groups[c].length) + '<div class="grid">' + groups[c].map(R.directory).join("") + '</div>' + listBand(i, names.length); }).join("");
      } else {
        browse.innerHTML = '<div class="' + (key === "news" ? "grid-2" : "grid") + '">' + items.map(R[TYPE[key]]).join("") + "</div>";
      }
    }
    [q, city, cat, when].forEach(function (el) { if (el) el.addEventListener("input", function () { draw(); paintClaimed(); }); });
    draw(); paintClaimed();
  }

  // Home page search: searches everything at once
  var hs = document.getElementById("home-search");
  if (hs) {
    var out = document.getElementById("search-results");
    hs.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var term = hs.q.value.trim().toLowerCase();
      if (!term) { out.hidden = true; return; }
      var html = "", total = 0;
      [["events", "Events"], ["deals", "Deals"], ["news", "Local news"], ["directory", "Businesses"]].forEach(function (pair) {
        var hits = SETS[pair[0]].filter(function (x) { return text(x).indexOf(term) > -1; });
        total += hits.length;
        if (hits.length) html += '<h3 class="month-head"><span class="stripe-mini"></span>' + pair[1] + '</h3><div class="grid">' + hits.slice(0, 6).map(R[TYPE[pair[0]]]).join("") + '</div>';
      });
      out.innerHTML = '<p class="meta" style="font-family:var(--mono)">' + total + ' result' + (total === 1 ? '' : 's') + ' for &ldquo;' + esc(term) + '&rdquo;</p>' + (html || '<div class="empty">Nothing matched. Try a city name or a word like &ldquo;pool&rdquo; or &ldquo;tacos&rdquo;.</div>');
      out.hidden = false;
      out.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // Listing tracking: counts views, profile views, calls and website clicks per business.
  var TRACK_BASE = S_API, TRACK = TRACK_BASE + "/t";
  // Which postcard mailing brought this visitor to this business (s.html adds &m=<route>:<mail date>, 2026-11-22).
  // Kept for the browser session, so a claim, share or opt-in a few pages later still counts for that card.
  var MAIL_RE = /^[a-z0-9-]{2,40}:\d{4}-\d{2}-\d{2}$/;
  (function () {
    var m = new URLSearchParams(location.search).get("m") || "", s = document.body && document.body.getAttribute("data-profile");
    if (s && MAIL_RE.test(m)) try { sessionStorage.setItem("cvs_mail:" + s, m); } catch (e) {}
  })();
  // "el-paseo:2026-11-27" -> "Palm Desert - El Paseo Area · Nov 27, 2026" (route names from data/routes.js or data/mailings.js when loaded).
  window.CVS_MAILING_LABEL = function (m) {
    var p = String(m || "").split(":"), route = p[0], day = p[1] || "", name = "";
    [window.CVS_ROUTES || [], window.CVS_MAILINGS || []].forEach(function (list) { list.forEach(function (r) { if (!name && (r.id || r.route) === route && r.name) name = r.name; }); });
    if (!name) name = route.split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
    var d = new Date(day + "T12:00:00Z");
    return name + (isNaN(d) ? "" : " \u00b7 " + d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }));
  };
  function mailFor(slug) {
    var m = ""; try { m = sessionStorage.getItem("cvs_mail:" + slug) || ""; } catch (e) {}
    if (!m && slug && document.body.getAttribute("data-profile") === slug) m = new URLSearchParams(location.search).get("m") || "";
    return MAIL_RE.test(m) ? m : "";
  }
  function track(slug, type) {
    if (!slug || window.CVS_NOTRACK || /localhost|127\.0\.0\.1|^file/.test(location.href)) return;
    var m = (type === "claim" || type === "share") ? mailFor(slug) : "";
    var body = JSON.stringify(m ? { b: slug, e: type, m: m } : { b: slug, e: type });
    try { if (navigator.sendBeacon && navigator.sendBeacon(TRACK, body)) return; } catch (e) {}
    try { fetch(TRACK, { method: "POST", body: body, keepalive: true, mode: "no-cors" }); } catch (e) {}
  }
  var seen = {};
  var io = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      var slug = en.target.getAttribute("data-biz");
      if (en.isIntersecting && !seen[slug]) { seen[slug] = 1; track(slug, "impression"); io.unobserve(en.target); }
    });
  }, { threshold: 0.5 });
  function watch() { if (io) document.querySelectorAll("[data-biz]:not([data-noimp])").forEach(function (el) { io.observe(el); }); }
  watch();
  new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest("[data-track]"); if (!a) return;
    var host = a.closest("[data-biz]"), type = a.getAttribute("data-track");
    if (host && (type === "call" || type === "website" || type === "contact")) track(host.getAttribute("data-biz"), type);
  });

  // Mobile sticky action bar on business profiles: Call / Directions / Website / Save docked to the bottom
  // of a phone screen once the visitor scrolls past the top. Rebuilt 2026-11-24 (TripAdvisor-style): the bar
  // carries data-biz so Call and Website taps count in the owner's stats like the buttons at the top
  // (the old bar's calls only reached Google Analytics). data-noimp keeps it out of "Listing seen".
  (function () {
    var slug = document.body.getAttribute("data-profile");
    var callLink = document.querySelector(".cta-row a[data-track=\"call\"]");
    var webLink = document.querySelector(".cta-row a[data-track=\"website\"]");
    var dirLink = document.querySelector(".pf-dir");
    var favBtn = document.querySelector(".cta-row [data-fav]");
    if (!slug || (!callLink && !dirLink && !webLink)) return;
    var ico = function (d) { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
    var I = {
      call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>',
      dir: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
      web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      fav: '<path d="M12 20.5s-7.5-4.6-9.4-9.3C1.4 8.3 3.2 4.8 6.6 4.5c2-.2 3.7.9 5.4 2.9 1.7-2 3.4-3.1 5.4-2.9 3.4.3 5.2 3.8 4 6.7-1.9 4.7-9.4 9.3-9.4 9.3Z"/>'
    };
    var ext = ' target="_blank" rel="noopener"';
    var html = '';
    if (callLink) html += '<a class="btn sc-call" href="' + esc(callLink.getAttribute("href")) + '" data-track="call">' + ico(I.call) + '<span>Call</span></a>';
    if (dirLink) html += '<a class="btn btn-ghost sc-ico" href="' + esc(dirLink.getAttribute("href")) + '"' + ext + '>' + ico(I.dir) + '<span>Directions</span></a>';
    if (webLink) html += '<a class="btn btn-ghost sc-ico" href="' + esc(webLink.getAttribute("href")) + '"' + ext + ' data-track="website">' + ico(I.web) + '<span>Website</span></a>';
    if (favBtn) html += '<button type="button" class="btn btn-ghost sc-ico fav-btn" data-fav="' + esc(favBtn.getAttribute("data-fav")) + '" aria-pressed="false">' + ico(I.fav) + '<span>Save</span></button>';
    var bar = document.createElement("div");
    bar.className = "sticky-cta";
    bar.setAttribute("data-biz", slug); bar.setAttribute("data-noimp", "");
    bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Quick actions");
    bar.innerHTML = html;
    document.body.appendChild(bar);
    document.body.classList.add("has-sticky-cta");
    var hero = document.querySelector(".pf-hero");
    function reveal() { bar.classList.toggle("is-visible", !hero || window.scrollY > hero.offsetHeight); }
    reveal();
    window.addEventListener("scroll", reveal, { passive: true });
  })();

  // Mobile app-style tab bar: a persistent bottom nav (Home / Events / Deals / Directory) on
  // every page on a phone, so the four things people actually come back for are always one thumb-tap
  // away instead of buried behind the hamburger menu. Skipped on business profiles, which already dock
  // Call/Directions there, and on the home page (2026-11-17), where the Valley Stories row does the same job.
  // Dark bar with line icons (restyled 2026-11-17; the old version used emoji).
  (function () {
    if (document.body.classList.contains("has-sticky-cta")) return;
    var p = location.pathname;
    if (document.getElementById("valley-stories")) return;
    function on(re) { return re.test(p); }
    var svg = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + "</svg>"; };
    var tabs = [
      { href: "", label: "Home", icon: svg('<path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9v10.5h4.5v-6h4v6h4.5V9"/>'), active: p === "/" || p === "/index.html" },
      { href: "events", label: "Events", icon: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/>'), active: on(/\/(events|event|this-weekend)(\/|\.html|$)/) },
      { href: "deals", label: "Deals", icon: svg('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.5"/>'), active: on(/\/deals(\/|\.html|$)/) },
      { href: "directory", label: "Directory", icon: svg('<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'), active: on(/\/(directory|business)(\/|\.html|$)/) }
    ];
    var bar = document.createElement("nav");
    bar.className = "tab-bar";
    bar.setAttribute("aria-label", "Quick navigation");
    bar.innerHTML = tabs.map(function (t) {
      return '<a href="' + ((ROOT + t.href) || "./") + '" class="tab' + (t.active ? " is-active" : "") + '"' + (t.active ? ' aria-current="page"' : "") +
        '><span class="tab-icon" aria-hidden="true">' + t.icon + '</span><span class="tab-label">' + t.label + "</span></a>";
    }).join("");
    document.body.appendChild(bar);
    document.body.classList.add("has-tabbar");
  })();

  // Spotlight search: one instant search over businesses, towns, categories, events, deals and guides,
  // from every page. The engine (assets/search.js) only loads the first time someone opens it.
  // Openers: the header search button (on phones too), the home hero search box, Cmd/Ctrl+K and "/".
  (function () {
    var loading = null;
    function openSearch(q, from) {
      if (window.CVS_GA) window.CVS_GA("search_open", { from: from });
      if (window.CVS_SEARCH) return window.CVS_SEARCH.open(q);
      if (!loading) loading = new Promise(function (ok) { var s = document.createElement("script"); s.src = ROOT + "assets/search.js?v=20261031a"; s.onload = ok; document.head.appendChild(s); });
      loading.then(function () { window.CVS_SEARCH.open(q); });
    }
    window.CVS_OPEN_SEARCH = openSearch;
    var nav = document.querySelector(".site-header .nav"), mt = nav && nav.querySelector(".menu-toggle");
    if (nav) {
      var mac = /Mac|iPhone|iPad/.test(navigator.platform || "");
      var b = document.createElement("button");
      b.type = "button"; b.className = "ss-open"; b.setAttribute("aria-label", "Search the site");
      b.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="m15.5 15.5 5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span class="ss-open-label">Search</span><kbd>' + (mac ? "⌘K" : "Ctrl K") + '</kbd>';
      b.addEventListener("click", function () { openSearch("", "header"); });
      nav.insertBefore(b, nav.querySelector(".menu-toggle, .nav-links"));
    }
    // Home hero: typing in the big search box opens the instant results with what was typed.
    var hq = document.getElementById("hq");
    if (hq) {
      // A tap opens it straight away (phones keep the keyboard up that way); keyboard users who tab in open it by typing.
      hq.addEventListener("click", function () { var v = hq.value; hq.value = ""; openSearch(v, "hero"); });
      hq.addEventListener("input", function () { var v = hq.value; hq.value = ""; openSearch(v, "hero"); });
      hq.form.addEventListener("submit", function (ev) { if (!hq.value.trim()) { ev.preventDefault(); ev.stopImmediatePropagation(); openSearch("", "hero"); } }, true);
    }
    document.addEventListener("keydown", function (ev) {
      var t = ev.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if ((ev.metaKey || ev.ctrlKey) && (ev.key === "k" || ev.key === "K")) { ev.preventDefault(); openSearch("", "shortcut"); }
      else if (ev.key === "/" && !typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey) { ev.preventDefault(); openSearch("", "shortcut"); }
    });
  })();

  // Google Analytics goal events (the tag in each page's <head> sets window.gtag and CVS_NOTRACK).
  function ga(name, params) {
    if (window.CVS_NOTRACK || typeof window.gtag !== "function") return;
    try { window.gtag("event", name, params || {}); } catch (e) {}
  }
  window.CVS_GA = ga;
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a[href]"); if (!a) return;
    var h = a.getAttribute("href"), host = a.closest("[data-biz]");
    var p = { business: host ? host.getAttribute("data-biz") : (document.body.getAttribute("data-profile") || "") };
    if (/^tel:/.test(h)) ga("call_click", p);
    else if (/^mailto:/.test(h)) ga("email_click", p);
    else if (a.hasAttribute("data-sponsor")) ga("sponsor_click", { sponsor: a.getAttribute("data-sponsor"), link_url: h });
    else if (/\/maps\/dir\//.test(h)) ga("directions_click", p);
    else if (/writereview/.test(h)) ga("review_click", p);
    else if (/pay\.coachellavalleyspotlight\.com|buy\.stripe\.com/.test(h)) { p.link_url = h; ga("begin_checkout", p); }
    else if (a.getAttribute("data-track") === "website" || h.indexOf("utm_source=" + S_UTM) >= 0) ga("website_click", p);
  }, true);
  // Google star ratings (2026-11-24): every profile with a Place ID, plus Premium/postcard cards once they scroll into view.
  // Premium profiles also get up to 3 reviews. Fetched live from the tracker each time (never stored, per Google's terms);
  // RATING remembers a lookup only for this page view, so re-rendered cards don't ask twice.
  var RATING = {};
  function getRating(slug, lite) {
    var k = slug + (lite ? ":lite" : "");
    if (!RATING[k]) RATING[k] = fetch(S_API + "/reviews?b=" + encodeURIComponent(slug) + (lite ? "&lite=1" : ""))
      .then(function (r) { return r.json(); }).then(function (g) { return g && g.ok && g.rating ? g : null; }).catch(function () { return null; });
    return RATING[k];
  }
  var stars = function (n) { var w = Math.max(0, Math.min(5, n)) / 5 * 100; return '<span class="gr-stars" role="img" aria-label="' + n + ' out of 5 stars"><span style="width:' + w + '%"></span></span>'; };
  var plural = function (n) { return n.toLocaleString() + ' Google review' + (n === 1 ? '' : 's'); };
  var ext = ' target="_blank" rel="noopener"';
  var pfSlug = document.body.getAttribute("data-profile");
  var rtLine = document.querySelector("[data-rating]"), grBox = document.querySelector("[data-reviews]");
  if (pfSlug && (rtLine || grBox)) getRating(pfSlug, !grBox).then(function (g) {
    if (!g) return;
    if (rtLine) {
      rtLine.innerHTML = '<b>' + g.rating.toFixed(1) + '</b>' + stars(g.rating) + (g.mapsUrl ? '<a href="' + esc(g.mapsUrl) + '"' + ext + ' data-track="google-reviews">' + plural(g.count) + '</a>' : '<span>' + plural(g.count) + '</span>');
      rtLine.hidden = false;
    }
    if (!grBox) return;
    var html = '<h2 class="month-head" style="margin-top:48px"><span class="stripe-mini"></span>Google reviews</h2>' +
      '<p class="gr-summary"><b>' + g.rating.toFixed(1) + '</b>' + stars(g.rating) + '<span>' + g.count.toLocaleString() + ' review' + (g.count === 1 ? '' : 's') + ' on Google</span></p>';
    if (g.reviews && g.reviews.length) html += '<div class="gr-list">' + g.reviews.map(function (r) {
      var who = r.authorUrl ? '<a href="' + esc(r.authorUrl) + '"' + ext + '>' + esc(r.author) + '</a>' : esc(r.author);
      return '<article class="gr-card"><div class="gr-head">' + (r.photo ? '<img src="' + esc(r.photo) + '" alt="' + esc((r.author || "Reviewer") + " profile photo") + '" width="36" height="36" loading="lazy" referrerpolicy="no-referrer">' : '') +
        '<div><b>' + who + '</b><span>' + stars(r.rating) + ' ' + esc(r.when) + '</span></div></div>' +
        '<p>' + esc(r.text) + '</p>' + (r.url ? '<a class="gr-more" href="' + esc(r.url) + '"' + ext + '>Read on Google &rarr;</a>' : '') + '</article>';
    }).join("") + '</div>';
    html += '<p class="gr-foot">Reviews from <b>Google Maps</b>' + (g.mapsUrl ? ' &middot; <a href="' + esc(g.mapsUrl) + '"' + ext + '>See all reviews &rarr;</a>' : '') + '</p>';
    grBox.innerHTML = html; grBox.hidden = false;
  });
  // Card stars: only looked up when the card is on screen. Cards are re-rendered by filters, so watch for new slots.
  if ("IntersectionObserver" in window) {
    var rtSeen = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target; rtSeen.unobserve(el);
        getRating(el.getAttribute("data-card-rating"), true).then(function (g) {
          if (!g) return;
          el.innerHTML = stars(g.rating) + '<b>' + g.rating.toFixed(1) + '</b><span class="cr-src">(' + g.count.toLocaleString() + ') on Google</span>';
          el.setAttribute("title", g.rating.toFixed(1) + " stars from " + plural(g.count)); el.hidden = false;
        });
      });
    }, { rootMargin: "200px 0px" });
    var rtScan = function () { document.querySelectorAll("[data-card-rating]:not([data-rt])").forEach(function (el) { el.setAttribute("data-rt", "1"); rtSeen.observe(el); }); };
    rtScan();
    var rtTimer; new MutationObserver(function () { clearTimeout(rtTimer); rtTimer = setTimeout(rtScan, 50); }).observe(document.body, { childList: true, subtree: true });
  }
  // Seasonal pieces: anything with data-until="YYYY-MM-DD" is removed after that day (the Halloween hero slide and chip).
  document.querySelectorAll("[data-until]").forEach(function (el) { if (iso(today) > el.getAttribute("data-until")) el.parentNode.removeChild(el); });
  var hpFirst = document.querySelector(".hero-panel .hp-slide");
  if (hpFirst && !document.querySelector(".hero-panel .hp-slide.is-on")) { hpFirst.hidden = false; hpFirst.classList.add("is-on"); }
  // Home hero panel: rotate "This weekend" with the ads on the current Spotlight postcard.
  // Pauses on hover/focus and with the pause button; no auto-rotate for prefers-reduced-motion.
  var panel = document.querySelector(".hero-panel .hp-slides");
  var ads = directory.filter(function (b) { return b.postcard && b.image && !b.sample; });
  if (panel && ads.length) {
    ads.forEach(function (b) {
      var slug = slugOf(b), d = document.createElement("div");
      d.className = "hp-slide hp-ad"; d.setAttribute("role", "group"); d.setAttribute("aria-roledescription", "slide"); d.setAttribute("aria-label", b.name);
      d.setAttribute("data-biz", slug); d.setAttribute("data-noimp", ""); d.hidden = true;
      d.innerHTML = '<span class="eyebrow"><span class="stripe-mini"></span>Sponsored &middot; On the Spotlight postcard</span>' +
        '<a class="hp-ad-img" href="' + ROOT + 'business/' + slug + '/"><img src="' + ROOT + esc(b.image) + '" alt="' + esc(b.imageAlt || b.name + " ad") + '" loading="lazy"></a>' +
        '<a class="more" href="' + ROOT + 'business/' + slug + '/">' + esc(b.name) + ' &rarr;</a>';
      panel.appendChild(d);
    });
    var slides = panel.querySelectorAll(".hp-slide"), cur = 0, timer = null, paused = false;
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var bar = document.createElement("div"); bar.className = "hp-controls";
    var dots = [].map.call(slides, function (sl, i) {
      var b = document.createElement("button"); b.type = "button"; b.className = "hp-dot";
      b.setAttribute("aria-label", "Show " + sl.getAttribute("aria-label")); b.addEventListener("click", function () { show(i); stop(); });
      bar.appendChild(b); return b;
    });
    var pb = document.createElement("button"); pb.type = "button"; pb.className = "hp-pause"; bar.appendChild(pb);
    panel.parentNode.appendChild(bar);
    function show(i) {
      slides[cur].hidden = true; slides[cur].classList.remove("is-on"); dots[cur].removeAttribute("aria-current");
      cur = (i + slides.length) % slides.length;
      slides[cur].hidden = false; slides[cur].classList.add("is-on"); dots[cur].setAttribute("aria-current", "true");
      var slug = slides[cur].getAttribute("data-biz");
      if (slug && !seen[slug]) { seen[slug] = 1; track(slug, "impression"); }
    }
    function start() { if (reduce || paused) return; clearInterval(timer); timer = setInterval(function () { show(cur + 1); }, 6000); }
    function stop() { clearInterval(timer); timer = null; }
    function label() { pb.textContent = paused || reduce ? "Play" : "Pause"; pb.setAttribute("aria-label", (paused || reduce ? "Play" : "Pause") + " slideshow"); }
    pb.addEventListener("click", function () { if (paused || reduce) { paused = false; reduce = false; start(); } else { paused = true; stop(); } label(); });
    var box = panel.parentNode;
    box.addEventListener("mouseenter", stop); box.addEventListener("mouseleave", start);
    box.addEventListener("focusin", stop); box.addEventListener("focusout", function (e) { if (!box.contains(e.relatedTarget)) start(); });
    dots[0].setAttribute("aria-current", "true"); label(); start();
  }

  // Site visitors: count each browser once per day, then show today's and this month's totals.
  var VAPI = S_API;
  var pDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
  var lastDay = null;
  try { lastDay = localStorage.getItem("cvs_visit_day"); } catch (e) {}
  if (lastDay !== pDay) { track(S.visit || "cvs-site", "visit"); try { localStorage.setItem("cvs_visit_day", pDay); } catch (e) {} }
  var pills = document.querySelectorAll("[data-visitors]");
  if (pills.length) setTimeout(function () {
    fetch(VAPI + "/visitors").then(function (r) { return r.json(); }).then(function (v) {
      pills.forEach(function (p) {
        p.querySelector('[data-v="today"]').textContent = (v.today || 0).toLocaleString();
        p.querySelector('[data-v="month"]').textContent = (v.month || 0).toLocaleString();
        p.hidden = false;
      });
    }).catch(function () {});
  }, 600);

  var prof = document.body.getAttribute("data-profile");
  if (prof) track(prof, "profile");

  // Pre-pick the listing type on the submit form from ?plan=
  var plan = new URLSearchParams(location.search).get("plan"), planSel = document.getElementById("plan");
  if (plan && planSel) { planSel.value = plan === "premium" ? "Premium listing" : "Basic listing (free)"; var ty = document.getElementById("type"); if (ty) ty.value = "A business listing"; }
  // Golf: submit?type=golf&name=<course> pre-picks "A golf course" (and the course name when sending an update)
  var sp = new URLSearchParams(location.search), tySel = document.getElementById("type");
  if (sp.get("type") === "event" && tySel) tySel.value = "An event";
  if (sp.get("type") === "golf" && tySel) {
    tySel.value = "A golf course";
    var bz = document.querySelector('#form input[name="business"]'), tt = document.querySelector('#form input[name="title"]');
    if (sp.get("name")) { if (bz) bz.value = sp.get("name"); if (tt) tt.value = "Update for " + sp.get("name"); }
    else if (tt) tt.placeholder = "Course name";
  }

  // City pages: close the "Browse <City> businesses by type" panel on an outside click or Escape.
  document.addEventListener("click", function (ev) { document.querySelectorAll("details.type-menu[open]").forEach(function (d) { if (!d.contains(ev.target)) d.open = false; }); });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") document.querySelectorAll("details.type-menu[open]").forEach(function (d) { d.open = false; d.querySelector("summary").focus(); }); });

  // Mobile menu
  var t = document.querySelector(".menu-toggle");
  if (t) t.addEventListener("click", function () {
    var nav = t.closest(".nav"); var open = nav.classList.toggle("open"); t.setAttribute("aria-expanded", open);
  });

  // Cities dropdown in the main menu: click/tap to open, Escape or a click outside closes it.
  document.querySelectorAll(".sub-toggle").forEach(function (btn) {
    var li = btn.parentNode;
    function set(open) { li.classList.toggle("open", open); btn.setAttribute("aria-expanded", open); }
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var open = !li.classList.contains("open");
      // Only one menu open at a time (Events and Things to do, 2026-11-24).
      if (open) document.querySelectorAll(".has-sub.open").forEach(function (o) { if (o !== li) { o.classList.remove("open"); var b = o.querySelector(".sub-toggle"); if (b) b.setAttribute("aria-expanded", "false"); } });
      set(open);
    });
    document.addEventListener("click", function (ev) { if (!li.contains(ev.target)) set(false); });
    li.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && li.classList.contains("open")) { set(false); btn.focus(); } });
    // Mark the current page inside the dropdown (city pages, events, golf and its course pages, dog parks) and light up its button.
    var path = location.pathname.replace(/\.html$/, "").replace(/\/index$/, "/");
    li.querySelectorAll(".sub-menu a").forEach(function (a) {
      var u = new URL(a.href, location.href), p = u.pathname;
      // Links with a query (like directory?category=Happy hours) only match when the query matches too.
      if (u.search && u.search !== location.search) return;
      if (path === p || (p.slice(-1) === "/" && path.indexOf(p) === 0)) a.setAttribute("aria-current", "page");
    });
    if (li.querySelector('.sub-menu a[aria-current="page"]')) btn.classList.add("current");
  });

  // Forms: saved by the tracker (shows on the admin page) and emailed to Todd. If the tracker can't be reached, send straight to Formspree.
  // Contact form: fill in from links like contact?topic=Fix%20or%20update%20a%20listing&about=Name&city=Indio&page=business/x/
  document.querySelectorAll("form[data-prefill]").forEach(function (f) {
    var sp = new URLSearchParams(location.search);
    ["topic", "about", "city", "page"].forEach(function (k) {
      var el = f.elements[k], v = sp.get(k);
      if (!el || !v) return;
      if (el.tagName === "SELECT" && ![].some.call(el.options, function (o) { return o.value === v || o.text === v; })) return;
      el.value = v;
    });
  });
  document.querySelectorAll("form[data-ajax]").forEach(function (f) {
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var status = f.querySelector(".form-status"), btn = f.querySelector("button[type=submit]");
      var body = {}; new FormData(f).forEach(function (v, k) { if (typeof v === "string") body[k] = v; });
      if (window.CVS_REF()) body.referred_by = window.CVS_REF();
      function direct() { return fetch(f.action, { method: "POST", body: new FormData(f), headers: { Accept: "application/json" } }).then(function (r) { if (!r.ok) throw new Error(""); }); }
      btn.disabled = true; status.textContent = "Sending...";
      fetch(VAPI + "/submission", { method: "POST", body: JSON.stringify(body) })
        .then(function (r) {
          if (r.ok) return r.json().then(function (d) { mailTodd(d.notice); }, function () {});
          if (r.status === 400 || r.status === 429) return r.json().then(function (d) { throw new Error(d.error || ""); });
          return direct();
        }, direct)
        .then(function () { ga("generate_lead", { form: "submit", kind: body.type || body.plan || "" }); f.reset(); status.textContent = f.getAttribute("data-thanks") || "Got it. Thank you!"; })
        .catch(function (err) { status.textContent = err.message || "That did not go through. Please call or text (760) 422-5475."; })
        .finally(function () { btn.disabled = false; });
    });
  });

  // Formspree drops emails sent from the tracker's servers, so the browser sends the tracker's email notice.
  function mailTodd(n) { if (!n) return; var fd = new FormData(); Object.keys(n).forEach(function (k) { if (n[k] != null) fd.append(k, String(n[k])); }); fetch("https://formspree.io/f/myezyype", { method: "POST", headers: { Accept: "application/json" }, body: fd }).catch(function () {}); }

  // Email signups (footer, the exit popup) and the city route waitlist: saved by the tracker.
  // Delegated on document (not queried once at load) so forms injected later, like the popup, are covered too.
  var SIGNUP_THANKS = { news: "You're on the list. Thanks, neighbor!", waitlist: "You're on the waitlist. We'll reach out before the first card for your city goes out." };
  document.addEventListener("submit", function (ev) {
    var f = ev.target.closest && ev.target.closest("form[data-signup]");
    if (!f) return;
    ev.preventDefault();
    var kind = f.getAttribute("data-signup"), status = f.querySelector(".form-status"), btn = f.querySelector("button[type=submit]");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) { status.textContent = "Please add a valid email."; f.email.focus(); return; }
    if (f.business && !f.business.value.trim()) { status.textContent = "Please add your business name."; f.business.focus(); return; }
    if (kind === "waitlist" && f.city && f.city.tagName === "SELECT" && !f.city.value) { status.textContent = "Please pick your city."; f.city.focus(); return; }
    var body = { kind: kind, page: location.pathname };
    Array.prototype.forEach.call(f.elements, function (el) { if (el.name) body[el.name] = el.value; });
    btn.disabled = true; status.textContent = "Sending...";
    fetch(VAPI + "/signup", { method: "POST", body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || ""); mailTodd(d.notice); }); })
      .then(function () {
        ga(kind === "waitlist" ? "join_waitlist" : "email_signup", { page: location.pathname });
        if (kind === "news") { try { localStorage.setItem("cvs_subscribed", "1"); } catch (e) {} closePopup(); }
        f.reset(); status.textContent = SIGNUP_THANKS[kind];
      })
      .catch(function (err) { status.textContent = err.message || "That did not go through. Please call or text (760) 422-5475."; })
      .finally(function () { btn.disabled = false; });
  });

  // Exit-intent / scroll-depth email popup: offers the same free weekly signup as the footer, but at the
  // moment a visitor is about to leave (or has read enough to be interested), instead of only at the very
  // bottom of the page where almost nobody scrolls. Shown at most once; skipped entirely once subscribed.
  (function () {
    if (document.body.hasAttribute("data-no-popup")) return;
    var SEEN_KEY = "cvs_popup_seen", DAYS = 14;
    try {
      if (localStorage.getItem("cvs_subscribed") === "1") return;
      var seen = +localStorage.getItem(SEEN_KEY);
      if (seen && Date.now() - seen < DAYS * 86400000) return;
    } catch (e) {}
    var shown = false;
    function closePopup() {
      var o = document.querySelector(".popup-backdrop"); if (!o) return;
      o.remove(); document.removeEventListener("keydown", escPopup);
    }
    window.closePopup = closePopup; // referenced by the signup handler above, defined before this IIFE runs its course
    function escPopup(e) { if (e.key === "Escape") closePopup(); }
    // Towns and wording follow data/site.js, so an area site asks about its own towns.
    var CITIES = S.towns ? S.towns.concat("Other") : ["Palm Desert", "La Quinta", "Indio", "Indian Wells", "Rancho Mirage", "Cathedral City", "Palm Springs", "Coachella", "Desert Hot Springs", "Other"];
    function showPopup() {
      if (shown || document.querySelector(".popup-backdrop")) return;
      shown = true;
      var o = document.createElement("div"); o.className = "popup-backdrop";
      o.innerHTML = '<div class="popup-modal" role="dialog" aria-modal="true" aria-labelledby="pm-title">' +
        '<button type="button" class="popup-close" aria-label="Close">&times;</button>' +
        '<span class="eyebrow"><span class="stripe-mini"></span>Before you go</span>' +
        '<h3 id="pm-title">Get ' + (S.region || "the valley") + '&rsquo;s best deals, first.</h3>' +
        '<p>Join the neighbors getting the week&rsquo;s best local deals, events and news. Free, no spam.</p>' +
        '<form class="form signup-form" data-signup="news" novalidate>' +
        '<label class="sr-only" for="pm-email">Email</label><input id="pm-email" name="email" type="email" placeholder="you@email.com" autocomplete="email" required>' +
        '<label class="sr-only" for="pm-city">Your city</label><select id="pm-city" name="city"><option value="">Your city</option>' + CITIES.map(function (c) { return "<option>" + c + "</option>"; }).join("") + "</select>" +
        '<input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
        '<button class="btn" type="submit">Get the good stuff</button><p class="form-status" role="status"></p>' +
        "</form>" +
        '<button type="button" class="popup-dismiss">No thanks, maybe later</button>' +
        "</div>";
      document.body.appendChild(o);
      try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch (e) {}
      ga("popup_shown", { page: location.pathname });
      o.querySelector("#pm-email").focus();
      document.addEventListener("keydown", escPopup);
      o.addEventListener("click", function (e) { if (e.target === o || e.target.closest(".popup-close") || e.target.closest(".popup-dismiss")) closePopup(); });
    }
    // Desktop: exit intent, cursor leaving toward the top of the viewport.
    document.addEventListener("mouseout", function (e) { if (!e.relatedTarget && e.clientY < 10) showPopup(); });
    // Mobile / anyone who never trips exit intent: once they've read a good chunk of the page.
    window.addEventListener("scroll", function () {
      if (shown) return;
      var scrolled = (window.scrollY + window.innerHeight) / document.documentElement.scrollHeight;
      if (scrolled > 0.6) showPopup();
    }, { passive: true });
  })();

  // Advertise page: live sponsor-spot preview. Typing a business name/offer updates the mock ad in real time.
  (function () {
    var nameInput = document.getElementById("sp-try-name"), offerInput = document.getElementById("sp-try-offer");
    if (!nameInput || !offerInput) return;
    var card = document.getElementById("sp-preview"), ph = document.getElementById("sp-preview-ph"),
      h = document.getElementById("sp-preview-h"), p = document.getElementById("sp-preview-p"),
      claimBtn = document.getElementById("sp-claim-btn");
    var DEFAULT_H = h.textContent, DEFAULT_P = p.textContent, firedGa = false;
    function render() {
      var name = nameInput.value.trim(), offer = offerInput.value.trim();
      ph.textContent = name ? name : "Your photo or ad";
      h.textContent = name ? name + (offer ? "." : " is sponsored here.") : DEFAULT_H;
      p.textContent = offer || DEFAULT_P;
      var filled = !!(name || offer);
      card.classList.toggle("is-filled", filled);
      if (claimBtn) {
        claimBtn.classList.toggle("is-on", filled);
        var sp = new URLSearchParams(); sp.set("topic", "Sponsor a category");
        if (name) sp.set("about", name);
        claimBtn.href = "contact?" + sp.toString() + "#form";
      }
      if (filled && !firedGa) { firedGa = true; ga("generate_lead", { form: "sponsor_try_it" }); }
    }
    nameInput.addEventListener("input", render);
    offerInput.addEventListener("input", render);
  })();

  // Shared with assets/valley-cal.js (the "Valley Calendar" subscribe box).
  window.CVS_EVENTS = events; window.CVS_EVENT_SLUG = eventSlug;
  // "Apple / Outlook" calendar links: build the .ics file on click.
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("[data-ics]"); if (!a) return;
    ev.preventDefault();
    var slug = a.getAttribute("data-ics"), e = events.filter(function (x) { return eventSlug(x) === slug; })[0];
    if (!e) return;
    var url = URL.createObjectURL(new Blob([icsText(e)], { type: "text/calendar;charset=utf-8" })), dl = document.createElement("a");
    dl.href = url; dl.download = slug.slice(0, 60) + ".ics"; document.body.appendChild(dl); dl.click();
    setTimeout(function () { URL.revokeObjectURL(url); dl.remove(); }, 1000);
  });
  // Hover notes: any element with data-tip shows its text in a small bubble on hover, focus or tap (stats pages, owner dashboard).
  (function () {
    var bub = null, owner = null;
    function hide() { if (bub) bub.hidden = true; owner = null; }
    function show(el) {
      if (!bub) { bub = document.createElement("div"); bub.className = "tip-bubble"; bub.setAttribute("role", "tooltip"); document.body.appendChild(bub); }
      owner = el; bub.textContent = el.getAttribute("data-tip"); bub.hidden = false;
      var r = el.getBoundingClientRect(), w = bub.offsetWidth, h = bub.offsetHeight;
      var x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
      var y = r.bottom + 8; if (y + h > window.innerHeight - 8) y = r.top - h - 8;
      bub.style.left = x + "px"; bub.style.top = y + "px";
    }
    document.addEventListener("mouseover", function (e) { var el = e.target.closest && e.target.closest("[data-tip]"); if (el) show(el); else if (owner && document.activeElement !== owner) hide(); });
    document.addEventListener("focusin", function (e) { var el = e.target.closest && e.target.closest("[data-tip]"); if (el) show(el); });
    document.addEventListener("focusout", function (e) { if (e.target === owner) hide(); });
    document.addEventListener("click", function (e) { var el = e.target.closest && e.target.closest("[data-tip]"); if (el) { e.preventDefault(); if (owner === el && bub && !bub.hidden) hide(); else show(el); } else hide(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    window.addEventListener("scroll", hide, { passive: true });
  })();
})();
