/* Owner dashboard: edit your own listing. Link = owner.html?b=<slug>&key=<dashboard key> */
(function () {
  var S = window.SITE || {}, S_NAME = S.name || "Coachella Valley Spotlight", S_URL = S.url || "https://coachellavalleyspotlight.com";
  var API = S.tracker || "https://cvs-tracker.toddstpierre.workers.dev";
  var q = new URLSearchParams(location.search), slug = q.get("b") || "", key = q.get("key") || "";
  var out = document.getElementById("ow-out");
  var flash = "";
  var LABELS = [["impression", "Listing seen", "Times your listing card showed up on someone's screen while they browsed the directory, search results, a town page or the home page. Visits straight to your profile page are not counted here."], ["profile", "Profile views", "Visits to your profile page, whether people came from our site, Google or a link someone shared."], ["call", "Calls tapped", "Taps on your Call button or phone number on our site."], ["website", "Website visits", "Clicks from our site through to your website."], ["contact", "Saved to contacts", "Times someone tapped Save to contacts on your page to add your business to their phone. Your number, address and website stay right there in their contacts."], ["scan", "QR scans", "Times someone scanned the QR code on your postcard ad. Each scan opens your page on our site, and your deal if you have one."], ["claim", "Deals claimed", "Times someone opened your deal to claim it: from your page, the deals page or a postcard scan. Each one shows a code they can show you to redeem."], ["emailed", "Ad emailed", "Times someone asked for your ad or deal by email, after scanning your postcard or opening your deal. We emailed it to them so they have it when they need you."], ["lead", "New leads", "People who asked for your ad or deal by email and said it's OK for you to contact them. You get an email the moment it happens, and they're listed on your dashboard."], ["share", "Sent to a neighbor", "Times someone tapped Send to a neighbor to pass your ad or deal along to someone else."]];
  function tip(l) { return l[1] + ' <span class="stat-tip" tabindex="0" role="button" aria-label="What does ' + l[1] + ' mean?" data-tip="' + l[2].replace(/"/g, "&quot;") + '">?</span>'; }
  function monthName(ym) { var p = ym.split("-"); return new Date(+p[0], +p[1] - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function mailName(m) { return window.CVS_MAILING_LABEL ? window.CVS_MAILING_LABEL(m) : m; }
  function fail(m) { out.innerHTML = '<div class="empty">' + m + '</div>'; }
  // Signed-in owners don't need the private link: their Firebase login is sent instead (assets/auth.js).
  var bearer = null;
  function authHeaders() { return bearer ? { Authorization: "Bearer " + bearer } : {}; }
  if (!slug) return fail("Open your listing from <a href=\"account\">My Spotlight</a>, or use the private dashboard link we sent you.");

  // Formspree drops emails sent from the tracker's servers, so the browser sends the tracker's email notice.
  function mailTodd(n) { if (!n) return; var fd = new FormData(); Object.keys(n).forEach(function (k) { if (n[k] != null) fd.append(k, String(n[k])); }); fetch("https://formspree.io/f/myezyype", { method: "POST", headers: { Accept: "application/json" }, body: fd }).catch(function () {}); }
  function post(path, body) {
    body.b = slug; if (key) body.key = key;
    return fetch(API + path, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Something went wrong."); mailTodd(d.notice); return d; }); });
  }

  function tiles(set) {
    return '<div class="stats" style="margin-bottom:12px">' + LABELS.map(function (l) { return '<div class="stat"><b>' + (set[l[0]] || 0).toLocaleString() + '</b><span>' + tip(l) + '</span></div>'; }).join("") + '</div>';
  }

  function field(name, label, value, opts) {
    opts = opts || {};
    var input = opts.area
      ? '<textarea name="' + name + '" maxlength="' + opts.max + '" rows="' + (opts.rows || 3) + '">' + esc(value) + '</textarea>'
      : '<input name="' + name + '" type="' + (opts.type || "text") + '" maxlength="' + opts.max + '" value="' + esc(value) + '"' + (opts.ph ? ' placeholder="' + esc(opts.ph) + '"' : '') + '>';
    return '<label class="' + (opts.full ? "full" : "") + '">' + label + input + (opts.help ? '<small class="ow-help">' + opts.help + '</small>' : '') + '</label>';
  }

  function render(d) {
    var L = d.listing;
    document.getElementById("ow-title").textContent = L.name + (L.city && L.name.indexOf(L.city) === -1 ? " (" + L.city + ")" : "");
    document.getElementById("ow-sub").innerHTML = "Hi " + esc(d.owner.name || "there") + ". Update your listing below. Changes go live on the site in about a minute. <a href=\"business/" + esc(L.slug) + "/\" target=\"_blank\" rel=\"noopener\">View your public page &rarr;</a>";
    var html = '';
    html += '<p class="meta" style="font-family:var(--mono);font-size:13px;margin:0 0 8px">' + esc(L.category) + ' &middot; ' + esc(L.city) + ' &middot; ' + (L.premium ? '<span style="color:#7a4a00">PREMIUM LISTING</span>' : 'BASIC LISTING') + '</p>';
    var sv = +d.saves || 0;
    html += '<p class="ow-saves"><span class="ow-heart" aria-hidden="true">&#9829;</span> ' + (sv ? '<strong>' + sv + (sv === 1 ? ' person has' : ' people have') + ' saved ' + esc(L.name) + '</strong> to their My Spotlight.' : 'When people tap the heart on your listing to save it, you&rsquo;ll see how many here.') + (sv && !L.premium ? ' Premium puts your special offer in front of everyone who saved you.' : '') + '</p>';

    if ((L.premium || L.postcard) && d.stats) {
      var S = d.stats, months = Object.keys(S.months || {}).sort().reverse();
      html += '<h2 class="month-head"><span class="stripe-mini"></span>Your numbers: ' + monthName(S.labels.thisMonth) + ' so far</h2>' + tiles(S.thisMonth);
      html += '<h2 class="month-head"><span class="stripe-mini"></span>' + monthName(S.labels.lastMonth) + '</h2>' + tiles(S.lastMonth);
      html += '<h2 class="month-head"><span class="stripe-mini"></span>Last 30 days</h2>' + tiles(S.last30);
      if (months.length) html += '<details style="margin:8px 0 16px"><summary style="cursor:pointer;font-weight:600">Month by month</summary><div class="table-scroll" style="margin-top:12px"><table class="stats-table"><thead><tr><th>Month</th>' + LABELS.map(function (l) { return "<th>" + tip(l) + "</th>"; }).join("") + '</tr></thead><tbody>' +
        months.map(function (m) { return "<tr><td>" + monthName(m) + "</td>" + LABELS.map(function (l) { return "<td>" + (S.months[m][l[0]] || 0) + "</td>"; }).join("") + "</tr>"; }).join("") + '</tbody></table></div></details>';
      html += '<details style="margin:0 0 8px"><summary style="cursor:pointer;font-weight:600">What these numbers mean</summary><dl class="facts" style="margin-top:12px">' + LABELS.map(function (l) { return "<dt>" + l[1] + "</dt><dd>" + l[2] + "</dd>"; }).join("") + '</dl>' +
        '<p class="risk">Counts come from this site only. Bots and people who block tracking are not counted, so real numbers run a little higher. Times are Pacific.</p></details>';
    }

    // By postcard mailing (2026-11-22): every ad on every card has its own QR code, so each mailing gets its own line.
    if ((L.premium || L.postcard) && d.stats && (d.mailings || []).length) {
      var MK = [["scan", "QR scans"], ["emailed", "Ad emailed"], ["lead", "New leads"], ["claim", "Deals claimed"], ["share", "Sent to a neighbor"]];
      html += '<h2 class="month-head"><span class="stripe-mini"></span>By postcard mailing</h2>' +
        '<p style="margin:0 0 10px">Your ad has its own QR code on each postcard, so you can see what each mailing brought in.</p>' +
        '<div class="table-scroll"><table class="stats-table"><thead><tr><th>Postcard</th>' + MK.map(function (k) { return "<th>" + k[1] + "</th>"; }).join("") + '</tr></thead><tbody>' +
        d.mailings.map(function (x) { return "<tr><td><strong>" + esc(mailName(x.mailing)) + "</strong></td>" + MK.map(function (k) { return "<td>" + (x[k[0]] || 0) + "</td>"; }).join("") + "</tr>"; }).join("") +
        '</tbody></table></div><p class="risk" style="margin:8px 0 16px">Deals claimed and shares only count here when they came from a postcard scan. Your totals above include everything.</p>';
    }

    // Leads (2026-11-21): people who asked for their ad/deal by email and OK'd being contacted (tracker POST /optin).
    if ((L.premium || L.postcard) && d.stats) {
      var LD = d.leads || [], SRC = { qr: "Scanned your postcard", share: "Shared link", deal: "Deals page", profile: "Your page" };
      html += '<h2 class="month-head"><span class="stripe-mini"></span>Your leads' + (LD.length ? " (" + LD.length + ")" : "") + '</h2>';
      html += LD.length
        ? '<p style="margin:0 0 10px">These people asked for your ad or deal and said it&rsquo;s OK for you to contact them. You also get an email for each one the moment it comes in. <button type="button" class="btn btn-ghost" id="ow-leads-csv" style="margin-left:6px">Download list (CSV)</button></p>' +
          '<div class="table-scroll"><table class="stats-table"><thead><tr><th>Email</th><th>How they found you</th><th>Postcard</th><th>When</th></tr></thead><tbody>' +
          LD.map(function (l) { return '<tr><td><a href="mailto:' + esc(l.email) + '">' + esc(l.email) + '</a></td><td>' + esc(SRC[l.src] || "Our site") + '</td><td>' + (l.mailing ? esc(mailName(l.mailing)) : "&mdash;") + '</td><td>' + esc(new Date(l.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })) + '</td></tr>'; }).join("") + '</tbody></table></div>'
        : '<p class="risk" style="margin:0 0 16px">When someone scans your postcard, asks for your ad by email and says it&rsquo;s OK for you to contact them, they show up here and you get an email right away.</p>';
    }

    html += '<div class="ow-split"><div class="ow-main">';
    html += '<h2 class="month-head"><span class="stripe-mini"></span>Your details</h2><div class="card" style="padding:28px"><form class="form" id="ow-form">';
    html += field("blurb", "Short description (shows on the directory card)", L.blurb, { full: true, area: true, max: 220, rows: 2, help: "Up to 220 characters." });
    html += field("phone", "Phone", L.phone, { type: "tel", max: 25 });
    html += field("url", "Website", L.url, { max: 200, ph: "yourbusiness.com" });
    html += field("address", "Address (optional)", L.address, { full: true, max: 150 });
    if (L.premium) {
      html += field("about", "About your business (shows on your profile page)", L.about, { full: true, area: true, max: 900, rows: 5, help: "Up to 900 characters." });
      html += field("hours", "Hours", L.hours, { full: true, max: 160, ph: "Mon to Fri 8 AM to 5 PM, Sat 9 AM to 1 PM" });
      html += '<fieldset class="full ow-offer"><legend>Special offer (shows on your listing and the Deals page)</legend>' +
        field("offer_title", "Offer headline", L.offer.title, { max: 60, ph: "10% off your first visit" }) +
        field("offer_expires", "Ends on (optional)", L.offer.expires, { type: "date", max: 10 }) +
        field("offer_details", "Fine print", L.offer.details, { full: true, max: 220, ph: "New customers only. Mention " + S_NAME + "." }) +
        '<small class="ow-help full">Clear the headline to remove the offer.</small></fieldset>';
    }
    html += '<div class="full"><button class="btn" type="submit">Save changes</button></div><p class="form-status" id="ow-msg" role="status"></p></form></div>';
    html += '</div><aside class="ow-side">' + (S.badge === false ? "" : badgeCard()) + '</aside></div>';

    if (L.premium) {
      html += '<h2 class="month-head"><span class="stripe-mini"></span>Photos</h2><div class="card" style="padding:28px">' +
        '<p style="margin-top:0">Up to 8 photos for your profile page. Big photos are resized automatically.</p>' +
        '<div class="ow-photos" id="ow-photos">' + (L.gallery.length ? L.gallery.map(function (g) {
          return '<figure><img src="' + esc(g) + '" alt="Your listing photo" onerror="this.closest(\'figure\').classList.add(\'ow-pending\')"><button type="button" class="btn btn-ghost" data-del="' + esc(g) + '">Remove</button></figure>';
        }).join("") : '<p class="risk">No photos yet.</p>') + '</div>' +
        (L.gallery.length < 8 ? '<label class="btn btn-ghost" style="margin-top:12px">Add a photo<input type="file" id="ow-file" accept="image/jpeg,image/png,image/webp" hidden></label>' : '') +
        '<p class="form-status" id="ow-photo-msg" role="status">' + esc(flash) + '</p></div>';
      flash = "";
    } else if (S.premium !== false) { // an area site without Premium (data/site.js) leaves this out
      html += '<div class="biz-band" style="margin-top:32px"><p style="color:#fff"><strong>Want photos, hours, a special offer and monthly stats?</strong><br>Premium is $49 a month or $438 a year, or free while you&rsquo;re on a Spotlight postcard.</p><a class="btn" href="advertise.html#plans">See Premium</a></div>';
    }
    out.innerHTML = html;
    var csvBtn = document.getElementById("ow-leads-csv");
    if (csvBtn) csvBtn.addEventListener("click", function () {
      var q = function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; };
      var rows = [["Email", "How they found you", "Postcard", "Date"]].concat((d.leads || []).map(function (l) { return [l.email, l.src || "", l.mailing ? mailName(l.mailing) : "", (l.created_at || "").slice(0, 10)]; }));
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([rows.map(function (r) { return r.map(q).join(","); }).join("\n")], { type: "text/csv" }));
      a.download = L.slug + "-leads.csv"; document.body.appendChild(a); a.click(); a.remove();
    });
    wire(L);
    if (S.badge !== false) badge(L); // the "Find us on" badge images are the valley's; an area without its own sets badge: false
  }

  // "Find us on Coachella Valley Spotlight" badge: copy-and-paste code for the owner's own website.
  function badge(L) {
    var code = document.getElementById("ow-badge-code"), msg = document.getElementById("ow-badge-msg");
    function fill() {
      var t = (document.querySelector('input[name="ow-badge"]:checked') || {}).value || "light";
      code.value = '<a href="https://coachellavalleyspotlight.com/business/' + esc(L.slug) + '/" title="' + esc(L.name) + ' on Coachella Valley Spotlight">' +
        '<img src="https://coachellavalleyspotlight.com/assets/badge/find-us-' + t + '.png" alt="Find ' + esc(L.name) + ' on Coachella Valley Spotlight" width="240" height="72" style="border:0"></a>';
    }
    document.querySelectorAll('input[name="ow-badge"]').forEach(function (r) { r.addEventListener("change", function () { fill(); msg.textContent = ""; }); });
    document.getElementById("ow-badge-copy").addEventListener("click", function () {
      code.select();
      var done = function () { msg.textContent = "Copied! Paste it into your website."; };
      if (navigator.clipboard) navigator.clipboard.writeText(code.value).then(done, function () { document.execCommand("copy"); done(); });
      else { document.execCommand("copy"); done(); }
    });
    fill();
  }

  function badgeCard() {
    return '<h2 class="month-head"><span class="stripe-mini"></span>Add our badge to your website</h2><div class="card" style="padding:28px">' +
      '<p style="margin-top:0">Put this badge on your website so customers can find your listing here. Pick a style, copy the code, and paste it into your site where you want the badge to show (a footer works well). If someone else runs your website, just send them the code.</p>' +
      '<div class="ow-badges" role="radiogroup" aria-label="Badge style">' + ["light", "dark"].map(function (t, i) {
        return '<label class="ow-badge"><input type="radio" name="ow-badge" value="' + t + '"' + (i ? '' : ' checked') + '><img src="assets/badge/find-us-' + t + '.png" alt="' + (i ? 'Dark' : 'Light') + ' badge" width="240" height="72"><span>' + (i ? 'Dark' : 'Light') + '</span></label>';
      }).join("") + '</div>' +
      '<label class="ow-help" for="ow-badge-code" style="display:block;margin:16px 0 6px">Badge code</label>' +
      '<textarea id="ow-badge-code" readonly rows="4" style="width:100%;font-family:var(--mono);font-size:12.5px"></textarea>' +
      '<p style="margin:12px 0 0"><button class="btn" type="button" id="ow-badge-copy">Copy code</button> <span class="form-status" id="ow-badge-msg" role="status"></span></p></div>';
  }

  function wire(L) {
    var form = document.getElementById("ow-form"), msg = document.getElementById("ow-msg");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = form.querySelector("button[type=submit]"); btn.disabled = true; msg.textContent = "Saving…";
      var f = { blurb: form.blurb.value, phone: form.phone.value, url: form.url.value, address: form.address.value };
      if (L.premium) { f.about = form.about.value; f.hours = form.hours.value; f.offer = { title: form.offer_title.value, details: form.offer_details.value, expires: form.offer_expires.value }; }
      post("/owner/update", { fields: f }).then(function (d) {
        msg.textContent = d.changed.length ? "Saved! Your page updates in about a minute." : "No changes to save.";
        btn.disabled = false;
      }).catch(function (err) { msg.textContent = err.message; btn.disabled = false; });
    });

    var photoMsg = document.getElementById("ow-photo-msg");
    document.querySelectorAll("[data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        b.disabled = true; photoMsg.textContent = "Removing…";
        post("/owner/photo/delete", { path: b.getAttribute("data-del") }).then(function () { flash = "Removed."; reload(); }).catch(function (err) { photoMsg.textContent = err.message; b.disabled = false; });
      });
    });
    var file = document.getElementById("ow-file");
    if (file) file.addEventListener("change", function () {
      var f = file.files[0]; if (!f) return;
      photoMsg.textContent = "Uploading…";
      shrink(f).then(function (b64) { return post("/owner/photo", { data: b64 }); })
        .then(function () { flash = "Added! It shows on your page in about a minute."; reload(); })
        .catch(function (err) { photoMsg.textContent = err.message || "That photo didn’t upload."; });
    });
  }

  // Resize to at most 1600px wide/tall and re-encode as JPEG, so uploads stay small.
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/jpeg", 0.82).split(",")[1]);
      };
      img.onerror = function () { reject(new Error("That file isn’t a photo we can read. Try a JPG or PNG.")); };
      img.src = url;
    });
  }

  function reload() {
    fetch(API + "/owner?b=" + encodeURIComponent(slug) + (key ? "&key=" + encodeURIComponent(key) : ""), { headers: authHeaders() })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error); return d; }); })
      .then(render).catch(function (err) { fail(err.message || "Could not load your listing. Try again in a minute."); });
  }
  if (key) return reload();
  // No private link: wait for the site's sign-in, then use it.
  out.innerHTML = '<div class="empty">Checking your sign-in&hellip;</div>';
  (function waitAuth(n) {
    if (!window.CVS_AUTH) return n > 100 ? fail("Sign-in didn&rsquo;t load. Refresh the page.") : setTimeout(function () { waitAuth(n + 1); }, 100);
    window.CVS_AUTH.ready.then(function (u) {
      if (!u) return fail('Please <a href="' + window.CVS_AUTH.signInUrl() + '">sign in</a> with the email you used to claim this listing.');
      window.CVS_AUTH.token().then(function (t) { bearer = t; reload(); });
    });
  })(0);
})();
