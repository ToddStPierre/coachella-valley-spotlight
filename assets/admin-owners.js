/* Admin: pending claims and owner dashboard links. Shown on stats.html?admin=KEY */
(function () {
  var API = "https://cvs-tracker.toddstpierre.workers.dev";
  var admin = (new URLSearchParams(location.search).get("admin") || (function () { try { return sessionStorage.getItem("cvs_admin"); } catch (e) { return null; } })()); if (!admin || window.CVS_IS_REPORT) return;
  var dir = (window.CVS && window.CVS.directory) || [];
  function nameOf(s) { var b = dir.filter(function (x) { return x.slug === s; })[0]; return b ? b.name : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var box = document.createElement("div"); box.id = "owners-admin"; box.style.marginTop = "48px";
  var status = document.createElement("p"); status.id = "own-msg"; status.className = "form-status"; status.setAttribute("role", "status"); status.style.cssText = "font-weight:600;margin-top:16px";
  document.getElementById("st-out").after(box); box.after(status);
  var base = location.origin + location.pathname.replace(/stats\.html$/, "");
  // The "give an owner access" picker: A to Z, narrowed by the search box. Nothing is picked until Todd picks it.
  function listingOptions(term, keep) {
    term = term.trim().toLowerCase();
    var list = dir.filter(function (b) { return b.slug && (b.name + " " + (b.city || "")).toLowerCase().indexOf(term) > -1; })
      .sort(function (x, y) { return x.name.localeCompare(y.name); });
    if (!list.length) return '<option value="" disabled>No listings match</option>';
    return list.map(function (b) {
      var on = b.slug === keep || (term && list.length === 1);
      return '<option value="' + esc(b.slug) + '"' + (on ? " selected" : "") + '>' + esc(b.name) + (b.city ? " (" + esc(b.city) + ")" : "") + '</option>';
    }).join("");
  }
  function link(o) { return base + "owner.html?b=" + o.slug + "&key=" + o.key; }
  function post(path, body) { body.key = admin; return fetch(API + path, { method: "POST", body: JSON.stringify(body) }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Failed"); return d; }); }); }

  function load() {
    fetch(API + "/admin/owners?key=" + encodeURIComponent(admin)).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) { box.innerHTML = ""; return; }
      var claims = d.claims.map(function (c) {
        return '<tr><td><strong>' + esc(nameOf(c.slug)) + '</strong></td><td>' + esc(c.name) + (c.role ? ' (' + esc(c.role) + ')' : '') + '<br><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a><br>' + esc(c.phone) + (c.note ? '<br><em>' + esc(c.note) + '</em>' : '') + '</td><td>' + esc(c.created_at.slice(0, 10)) +
          '</td><td><button class="btn" data-approve="' + esc(c.slug) + '" data-claim="' + c.id + '">Approve</button> <button class="btn btn-ghost" data-reject="' + c.id + '">Reject</button></td></tr>';
      }).join("");
      var owners = d.owners.map(function (o) {
        return '<tr><td><strong>' + esc(nameOf(o.slug)) + '</strong></td><td>' + esc(o.name) + '<br>' + esc(o.email) + '</td><td>' + (o.revoked ? 'Link cancelled' : '<a href="' + esc(link(o)) + '" target="_blank" rel="noopener">Open dashboard</a> &middot; <a href="#" data-copylink="' + esc(link(o)) + '">Copy link</a>') +
          '</td><td class="own-actions">' + (o.revoked ? '<button class="btn btn-ghost" data-approve="' + esc(o.slug) + '" data-name="' + esc(o.name) + '" data-email="' + esc(o.email) + '">Re-approve</button>' : '<button class="btn btn-ghost" data-newlink="' + esc(o.slug) + '" title="The old dashboard link stops working. The owner keeps access by signing in.">New link</button>') +
          ' <button class="btn btn-ghost own-remove" data-remove="' + esc(o.slug) + '" data-label="' + esc(nameOf(o.slug)) + '" data-who="' + esc(o.name || o.email) + '">Remove owner</button></td></tr>';
      }).join("");
      box.innerHTML = '<h2 class="month-head"><span class="stripe-mini"></span>Claim requests</h2>' +
        '<p class="risk">Call the business to confirm the person really works there before approving.</p>' +
        '<div class="table-scroll"><table class="stats-table"><thead><tr><th>Listing</th><th>Who</th><th>Sent</th><th></th></tr></thead><tbody>' + (claims || '<tr><td colspan="4">No claims waiting.</td></tr>') + '</tbody></table></div>' +
        '<h2 class="month-head"><span class="stripe-mini"></span>Owners</h2>' +
        '<div class="table-scroll"><table class="stats-table"><thead><tr><th>Listing</th><th>Owner</th><th>Dashboard</th><th></th></tr></thead><tbody>' + (owners || '<tr><td colspan="4">No owners yet.</td></tr>') + '</tbody></table></div>' +

        '<details style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">Give an owner access without a claim request</summary><form class="form" id="own-manual" style="margin-top:12px">' +
        '<label class="full">Find the listing<input type="search" id="own-find" placeholder="Type a business name or city" autocomplete="off"></label>' +
        '<label class="full">Listing<select name="b" id="own-pick" size="8" required>' + listingOptions("") + '</select></label>' +
        '<label>Owner name<input name="name" required></label><label>Owner email<input name="email" type="email" required></label>' +
        '<div class="full"><button class="btn" type="submit">Create dashboard link</button></div></form></details>';
    }).catch(function () {});
  }
  var msg = function (t) { status.textContent = t; };
  // The tracker emails the owner on approval (2026-11-28) and says whether it went out.
  function approvedMsg(d) {
    return d.emailed ? "Approved. The \u201cYou\u2019re approved\u201d email went to " + d.emailTo + " (you\u2019re BCC\u2019d). They sign in at coachellavalleyspotlight.com/account to manage it."
      : d.emailTo ? "Approved, but the email to " + d.emailTo + " didn\u2019t send. Email them yourself: sign in at coachellavalleyspotlight.com/account with that address."
      : "Approved. No valid email on file, so no email was sent. They sign in at coachellavalleyspotlight.com/account with the claim email.";
  }
  box.addEventListener("click", function (e) {
    var a = e.target.closest("[data-approve],[data-reject],[data-revoke],[data-newlink],[data-remove],[data-copylink]"); if (!a) return;
    e.preventDefault();
    if (a.dataset.copylink) { navigator.clipboard.writeText(a.dataset.copylink); a.textContent = "Copied"; return; }
    if (a.dataset.remove && !confirm("Remove " + a.dataset.who + " as the owner of " + a.dataset.label + "?\n\nThey lose access to the dashboard and their account, and the listing goes back to unclaimed. Anyone can claim it again later.")) return;
    a.disabled = true; msg("Working…");
    var job = a.dataset.approve ? post("/admin/approve", { b: a.dataset.approve, claim: a.dataset.claim ? +a.dataset.claim : undefined, name: a.dataset.name, email: a.dataset.email })
      : a.dataset.reject ? post("/admin/reject", { claim: +a.dataset.reject })
      : a.dataset.newlink ? post("/admin/newlink", { b: a.dataset.newlink })
      : a.dataset.remove ? post("/admin/remove", { b: a.dataset.remove })
      : post("/admin/revoke", { b: a.dataset.revoke });
    job.then(function (d) {
      msg(d.key ? approvedMsg(d) : d.removed ? "Owner removed. " + nameOf(d.removed) + " is unclaimed again (the site updates in a minute or two)." : a.dataset.newlink ? "New link made. The old dashboard link no longer works." : "Done.");
      load();
    }).catch(function (err) { msg(err.message); a.disabled = false; });
  });
  box.addEventListener("input", function (e) {
    if (e.target.id !== "own-find") return;
    var pick = document.getElementById("own-pick"); pick.innerHTML = listingOptions(e.target.value, pick.value);
  });
  box.addEventListener("keydown", function (e) { if (e.target.id === "own-find" && e.key === "Enter") e.preventDefault(); });
  box.addEventListener("submit", function (e) {
    if (e.target.id !== "own-manual") return; e.preventDefault();
    var f = e.target; msg("Working…");
    post("/admin/approve", { b: f.b.value, name: f.name.value, email: f.email.value }).then(function (d) { msg(approvedMsg(d)); load(); }).catch(function (err) { msg(err.message); });
  });
  load();
})();
