/* Spotlight HQ: edit any directory listing from the admin page (2026-11-09).
   Opened by any [data-edit="<slug>"] button (the Listings table), HQ.editListing(slug), or HQ.newListing().
   Saves through the tracker's POST /admin/listing (op save / create / remove), which commits data/directory.js
   the same way owner edits do. The site rebuilds itself, so changes are live in about a minute. */
(function () {
  var HQ = window.HQ; if (!HQ) return;
  var esc = HQ.esc;
  // City menu (2026-12-28): the area's own towns (data/site.js towns, e.g. the Pass Area's Banning, Beaumont, Calimesa
  // and Cherry Valley when HQ is switched to that area). The Coachella Valley's site.js has no towns, so it keeps this list.
  var VALLEY = ["Bermuda Dunes", "Cathedral City", "Coachella", "Desert Hot Springs", "Indian Wells", "Indio", "La Quinta", "Palm Desert", "Palm Springs", "Rancho Mirage", "Thousand Palms"];
  var CITIES = (window.SITE && window.SITE.towns && window.SITE.towns.length) ? window.SITE.towns.slice().sort() : VALLEY;
  function all() { return (window.CVS && window.CVS.directory) || []; }
  function uniq(key, filter) { var s = {}; all().forEach(function (b) { if (b[key] && (!filter || filter(b))) s[b[key]] = 1; }); return Object.keys(s).sort(); }
  // Types offered before any business uses them (also in admin-submissions.js).
  var EXTRA = ["Computer services"];
  function services() { var s = uniq("service"); return s.concat(EXTRA.filter(function (x) { return s.indexOf(x) < 0; })).sort(); }
  function field(label, name, val, o) {
    o = o || {};
    var input = o.area ? '<textarea name="' + name + '" rows="' + (o.rows || 3) + '" maxlength="' + (o.max || 900) + '">' + esc(val) + "</textarea>"
      : o.options ? '<select name="' + name + '">' + o.options.map(function (x) { return "<option" + (x === val ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select>"
      : '<input name="' + name + '" type="' + (o.type || "text") + '" value="' + esc(val) + '"' + (o.list ? ' list="' + o.list + '"' : "") + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : "") + (o.max ? ' maxlength="' + o.max + '"' : "") + ">";
    return '<label class="hq-f">' + label + input + (o.hint ? "<small>" + o.hint + "</small>" : "") + "</label>";
  }
  function toggle(name, title, hint, on) {
    return '<label class="hq-tg"><div><b>' + title + "</b><small>" + hint + '</small></div><input type="checkbox" name="' + name + '"' + (on ? " checked" : "") + "></label>";
  }

  function open(slug) {
    var isNew = !slug, b = isNew ? {} : all().filter(function (x) { return x.slug === slug; })[0];
    if (!b) { HQ.toast("That listing isn't in the directory file."); return; }
    var cats = uniq("category"), offer = b.offer || {};
    if (isNew) b = { category: cats.indexOf("Home services") > -1 ? "Home services" : cats[0], city: CITIES.indexOf("Palm Desert") > -1 ? "Palm Desert" : CITIES[0] };
    var body =
      '<fieldset class="hq-fs"><legend>Advertising</legend><div class="hq-toggles">' +
        toggle("premium", "Premium listing", "Gold border, sits above Basic, shows about, hours, offer and photos. Turn on after they pay.", b.premium || b.featured) +
        toggle("postcard", "On the postcard", "Shows the “Sponsor · On the Spotlight postcard” tag and gives them stats and a QR code.", b.postcard) +
      "</div>" +
      '<div class="hq-row" id="le-adsize"' + (b.postcard ? "" : " hidden") + ">" + field("Ad size on the card", "adSize", String(b.adSize || 1), { options: ["1", "2", "4", "8"], hint: "Spots their ad takes up." }) + "</div></fieldset>" +
      '<fieldset class="hq-fs"><legend>Basics</legend>' +
        field("Business name", "name", b.name || "", { max: 100 }) +
        '<div class="hq-row">' + field("Category", "category", b.category || "", { options: cats }) + field("Service", "service", b.service || "", { list: "le-services", hint: "What shows on the card, e.g. Plumbers." }) + "</div>" +
        '<datalist id="le-services">' + services().map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + "</datalist>" +
        '<div class="hq-row">' + field("City", "city", b.city || "", { options: CITIES.indexOf(b.city) > -1 || !b.city ? CITIES : CITIES.concat(b.city) }) + field("Phone", "phone", b.phone || "", { type: "tel", ph: "(760) 555-0123" }) + "</div>" +
        field("Website", "url", b.url || "", { ph: "https://" }) +
        field("Address", "address", b.address || "", { max: 160 }) +
        field("Short description", "blurb", b.blurb || "", { area: true, rows: 3, max: 400, hint: "One or two sentences. Shows on the directory card." }) +
      "</fieldset>" +
      '<fieldset class="hq-fs"><legend>Premium details</legend>' +
        field("About", "about", b.about || "", { area: true, rows: 4, max: 900 }) +
        '<div class="hq-row">' + field("Hours", "hours", b.hours || "", { max: 160 }) + field("Happy hour", "happyHour", b.happyHour || "", { ph: "Every day, 3 to 6 PM", hint: "Puts them in the Happy hours group." }) + "</div>" +
        field("Offer headline", "offerTitle", offer.title || "", { max: 60, ph: "10% off your first visit" }) +
        '<div class="hq-row">' + field("Offer fine print", "offerDetails", offer.details || "", { max: 220 }) + field("Offer ends", "offerExpires", offer.expires || "", { type: "date" }) + "</div>" +
      "</fieldset>";
    var links = isNew ? "" : '<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="hq-btn ghost sm" href="business/' + esc(b.slug) + '/" target="_blank" rel="noopener">' + HQ.icons.ext + "View live page</a>" +
      '<button type="button" class="hq-btn ghost sm" data-qr="' + esc(b.slug) + '" data-qr-name="' + esc(b.name) + '">' + HQ.icons.qr + "QR code</button></div>";
    var ownerBox = isNew ? "" : '<fieldset class="hq-fs" id="le-owner"><legend>Owner</legend><p class="hq-msg">Loading the owner…</p></fieldset>';
    var foot = (isNew ? "" : '<button type="button" class="hq-btn danger" data-remove>Remove</button>') + '<span class="hq-msg" id="le-msg"></span><span class="sp"></span>' +
      '<button type="button" class="hq-btn ghost" data-cancel>Cancel</button><button type="button" class="hq-btn accent" data-save>' + (isNew ? "Add listing" : "Save changes") + "</button>";
    HQ.drawer({
      eyebrow: isNew ? "Directory" : esc(b.city + " · " + (b.service || b.category)), title: isNew ? "New listing" : b.name,
      sub: isNew ? "Goes live as a free Basic listing unless you turn on Premium. Live in about a minute." : "Web address: business/" + esc(b.slug) + "/ (never changes)",
      body: links + ownerBox + body, foot: foot,
      onOpen: function (d, api) {
        var msg = d.querySelector("#le-msg");
        if (!isNew) owner(d.querySelector("#le-owner"), b);
        d.querySelector("[name=postcard]").addEventListener("change", function (e) { d.querySelector("#le-adsize").hidden = !e.target.checked; });
        d.querySelector("[data-cancel]").onclick = function () { api.close(); };
        var rm = d.querySelector("[data-remove]");
        if (rm) rm.onclick = function () {
          if (!rm.dataset.sure) { rm.dataset.sure = 1; rm.textContent = "Click again to remove"; return; }
          busy(true); msg.className = "hq-msg"; msg.textContent = "Removing…";
          HQ.post(HQ.TRACKER, "/admin/listing", { op: "remove", slug: b.slug }).then(function () {
            var list = all(), i = list.indexOf(b); if (i > -1) list.splice(i, 1);
            api.close(); HQ.toast(b.name + " removed. Gone from the site in about a minute."); changed();
          }).catch(fail);
        };
        function busy(on) { [].forEach.call(d.querySelectorAll(".hq-dr-foot button"), function (x) { x.disabled = on; }); }
        function fail(err) { busy(false); msg.className = "hq-msg err"; msg.textContent = err.message; }
        d.querySelector("[data-save]").onclick = function () {
          var v = function (n) { return d.querySelector("[name=" + n + "]").value.trim(); };
          var f = { name: v("name"), category: v("category"), service: v("service"), city: v("city"), phone: v("phone"), url: v("url"), address: v("address"), blurb: v("blurb"),
            about: v("about"), hours: v("hours"), happyHour: v("happyHour"),
            offer: { title: v("offerTitle"), details: v("offerDetails"), expires: v("offerExpires") },
            premium: d.querySelector("[name=premium]").checked, postcard: d.querySelector("[name=postcard]").checked };
          if (f.postcard) f.adSize = v("adSize"); else f.adSize = "";
          if (!isNew && (b.featured && !f.premium)) f.featured = false;
          if (!f.name || !f.service) { msg.className = "hq-msg err"; msg.textContent = "Name and service are required."; return; }
          busy(true); msg.className = "hq-msg"; msg.textContent = "Saving…";
          HQ.post(HQ.TRACKER, "/admin/listing", isNew ? { op: "create", fields: f } : { op: "save", slug: b.slug, fields: f }).then(function (res) {
            var entry = res.listing || {};
            if (isNew) all().push(entry); else { Object.keys(b).forEach(function (k) { if (k !== "slug") delete b[k]; }); Object.assign(b, entry); }
            api.close();
            HQ.toast(isNew ? (entry.name || f.name) + " added. Live in about a minute." : (res.changed && !res.changed.length ? "No changes to save." : b.name + " saved. Live in about a minute."));
            changed(entry.slug || b.slug);
          }).catch(fail);
        };
      }
    });
  }
  // Owner block in the listing drawer (2026-12-07; replaced the Owners table on the Members screen).
  // Shows who owns the listing, their dashboard link, New link and Remove owner. With no owner it shows any
  // pending claim for this listing (Approve / Reject) and a quick "give access" form. Uses the tracker's
  // /admin/owners, /admin/approve, /admin/reject, /admin/newlink and /admin/remove.
  function ownerLink(o) { return (window.HQ_AREA_URL ? window.HQ_AREA_URL + "/" : location.origin + location.pathname.replace(/stats\.html$/, "")) + "owner.html?b=" + o.slug + "&key=" + o.key; }
  function approvedMsg(d) {
    return d.emailed ? "Approved. The “You’re approved” email went to " + d.emailTo + "."
      : d.emailTo ? "Approved, but the email to " + d.emailTo + " didn’t send. Email them yourself."
      : "Approved. No valid email on file, so no email was sent.";
  }
  function owner(box, b) {
    var slug = b.slug, note = "";
    function line(label, val) { return "<dt>" + label + "</dt><dd>" + (val || "—") + "</dd>"; }
    function render() {
      fetch(HQ.TRACKER + "/admin/owners?key=" + encodeURIComponent(HQ.key)).then(function (r) { return r.json(); }).then(function (d) {
        if (d.error) throw new Error(d.error);
        var o = (d.owners || []).filter(function (x) { return x.slug === slug; })[0];
        var claims = (d.claims || []).filter(function (x) { return x.slug === slug; });
        var h = "<legend>Owner</legend>";
        if (o) {
          var link = o.revoked ? "" : ownerLink(o);
          h += '<dl class="hq-kv">' +
            line("Name", esc(o.name)) +
            line("Email", o.email ? '<a href="mailto:' + esc(o.email) + '">' + esc(o.email) + "</a>" : "") +
            line("Phone", o.phone ? '<a href="tel:' + esc(o.phone.replace(/[^\d+]/g, "")) + '">' + esc(o.phone) + "</a>" : "") +
            line("Approved", esc((o.approved_at || "").slice(0, 10))) +
            line("Account", o.uid ? "Has signed in at /account" : "Hasn’t signed in yet") +
            line("Dashboard", o.revoked ? "Link cancelled" : '<a href="' + esc(link) + '" target="_blank" rel="noopener">Open dashboard</a> &middot; <a href="#" data-own-copy="' + esc(link) + '">Copy link</a>') +
            "</dl>" +
            '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            (o.revoked ? '<button type="button" class="hq-btn ghost sm" data-own-approve data-name="' + esc(o.name) + '" data-email="' + esc(o.email) + '" data-phone="' + esc(o.phone) + '">Re-approve</button>'
              : '<button type="button" class="hq-btn ghost sm" data-own-newlink title="The old dashboard link stops working. The owner keeps access by signing in.">New link</button>') +
            '<button type="button" class="hq-btn danger sm" data-own-remove data-who="' + esc(o.name || o.email) + '">Remove owner</button></div>';
        } else {
          h += claims.map(function (c) {
            return '<div style="border:1px solid #efc9c2;border-radius:10px;padding:10px 12px;font-size:13.5px"><b>Claim request</b> from ' + esc(c.name) + (c.role ? " (" + esc(c.role) + ")" : "") +
              ", " + esc((c.created_at || "").slice(0, 10)) + "<br>" + (c.email ? '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>" : "") + (c.phone ? " &middot; " + esc(c.phone) : "") +
              (c.note ? "<br><em>" + esc(c.note) + "</em>" : "") + '<br><small>Call the business to confirm they really work there before approving.</small>' +
              '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="hq-btn sm" data-own-approve data-claim="' + c.id + '">Approve</button><button type="button" class="hq-btn ghost sm" data-own-reject="' + c.id + '">Reject</button></div></div>';
          }).join("") +
            '<p style="margin:0;font-size:13.5px;color:var(--hq-ink-3)">No owner. This listing is unclaimed.</p>' +
            '<details><summary style="cursor:pointer;font-weight:600;font-size:13.5px">Give an owner access</summary><div class="hq-row" style="margin-top:10px">' +
            '<label class="hq-f">Owner name<input data-own-name maxlength="80"></label><label class="hq-f">Owner email<input data-own-email type="email" maxlength="120"></label></div>' +
            '<label class="hq-f" style="margin-top:10px">Owner phone<input data-own-phone type="tel" maxlength="20" placeholder="(760) 555-0123"></label>' +
            '<button type="button" class="hq-btn sm" data-own-give style="margin-top:8px">Create dashboard link</button></details>';
        }
        box.innerHTML = h + '<span class="hq-msg' + (note && note.err ? " err" : note ? " ok" : "") + '" data-own-msg>' + esc(note.text || "") + "</span>";
      }).catch(function (err) { box.innerHTML = '<legend>Owner</legend><p class="hq-msg err">Couldn’t load the owner: ' + esc(err.message) + "</p>"; });
    }
    box.addEventListener("click", function (e) {
      var a = e.target.closest("[data-own-copy],[data-own-approve],[data-own-reject],[data-own-newlink],[data-own-remove],[data-own-give]"); if (!a) return;
      e.preventDefault();
      if (a.hasAttribute("data-own-copy")) { navigator.clipboard.writeText(a.getAttribute("data-own-copy")); a.textContent = "Copied"; return; }
      if (a.hasAttribute("data-own-remove") && !confirm("Remove " + a.dataset.who + " as the owner of " + b.name + "?\n\nThey lose access to the dashboard and their account, and the listing goes back to unclaimed. Anyone can claim it again later.")) return;
      var body, done;
      if (a.hasAttribute("data-own-give")) {
        var nm = box.querySelector("[data-own-name]").value.trim(), em = box.querySelector("[data-own-email]").value.trim(), ph = box.querySelector("[data-own-phone]").value.trim();
        if (!nm || !em) { box.querySelector("[data-own-msg]").textContent = "Name and email are both needed."; return; }
        body = ["/admin/approve", { b: slug, name: nm, email: em, phone: ph }]; done = approvedMsg;
      } else if (a.hasAttribute("data-own-approve")) {
        body = ["/admin/approve", { b: slug, claim: a.dataset.claim ? +a.dataset.claim : undefined, name: a.dataset.name, email: a.dataset.email, phone: a.dataset.phone }]; done = approvedMsg;
      } else if (a.hasAttribute("data-own-reject")) {
        body = ["/admin/reject", { claim: +a.getAttribute("data-own-reject") }]; done = function () { return "Claim rejected."; };
      } else if (a.hasAttribute("data-own-newlink")) {
        body = ["/admin/newlink", { b: slug }]; done = function () { return "New link made. The old dashboard link no longer works."; };
      } else {
        body = ["/admin/remove", { b: slug }]; done = function () { return "Owner removed. The listing is unclaimed again (the site updates in a minute or two)."; };
      }
      a.disabled = true; box.querySelector("[data-own-msg]").textContent = "Working…";
      HQ.post(HQ.TRACKER, body[0], body[1]).then(function (d) { note = { text: done(d) }; render(); if (window.HQ_CLAIMS_CHANGED) window.HQ_CLAIMS_CHANGED(); })
        .catch(function (err) { a.disabled = false; var m = box.querySelector("[data-own-msg]"); m.className = "hq-msg err"; m.textContent = err.message; });
    });
    render();
  }
  function changed(slug) { if (window.HQ_LISTINGS_CHANGED) window.HQ_LISTINGS_CHANGED(slug); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-edit]"); if (!b) return;
    e.preventDefault(); open(b.getAttribute("data-edit"));
  });
  HQ.editListing = open;
  HQ.newListing = function () { open(null); };
})();
