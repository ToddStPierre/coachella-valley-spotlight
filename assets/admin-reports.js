/* Admin: "Monthly reports" panel on stats.html in admin mode. One row per business that should get its numbers
   every month: claimed owners (with their email) plus Premium and postcard listings. "Email report" opens
   a preview of the designed report email (built by the tracker, POST /admin/report); Send emails it from Todd through Resend,
   with a copy to Todd, and logs it on the lead. "Sent" marks come from the tracker, so they show in every browser. */
(function () {
  var API = "https://cvs-tracker.toddstpierre.workers.dev", SITE = "https://coachellavalleyspotlight.com/";
  var admin = (new URLSearchParams(location.search).get("admin") || (function () { try { return sessionStorage.getItem("cvs_admin"); } catch (e) { return null; } })()); if (!admin || window.CVS_IS_REPORT) return;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function pl(x, one, many) { return x === 1 ? one : many; }
  function monthName(ym) { var p = ym.split("-"); return new Date(+p[0], +p[1] - 1, 1).toLocaleString("en-US", { month: "long" }); }

  var sent = {}; try { sent = JSON.parse(localStorage.getItem("cvs_reports_sent") || "{}"); } catch (e) {}
  function markSent(slug, ym) { sent[slug] = ym; try { localStorage.setItem("cvs_reports_sent", JSON.stringify(sent)); } catch (e) {} }

  var box = document.createElement("div"); box.id = "reports-admin"; box.style.marginBottom = "40px";
  var after = document.getElementById("cockpit-admin");
  if (after) after.after(box); else document.getElementById("st-out").before(box);

  function j(url) { return fetch(url).then(function (r) { return r.json(); }).catch(function () { return null; }); }
  Promise.all([j(API + "/admin/owners?key=" + encodeURIComponent(admin)), j(API + "/stats/all?key=" + encodeURIComponent(admin))]).then(function (r) {
    var owners = (r[0] && r[0].owners || []).filter(function (o) { return !o.revoked; }), stats = r[1] && r[1].businesses || [];
    if (!stats.length) return;
    var dir = (window.CVS && window.CVS.directory) || [], by = {}, info = {};
    stats.forEach(function (s) { by[s.slug] = s; });
    dir.forEach(function (b) { if (b.slug) info[b.slug] = b; });
    var ym = (function () { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); })();
    var rows = {};
    owners.forEach(function (o) { rows[o.slug] = { slug: o.slug, who: o.name, email: o.email }; });
    dir.forEach(function (b) { if (b.slug && !b.sample && (b.premium || b.postcard || b.featured) && !rows[b.slug]) rows[b.slug] = { slug: b.slug, who: "", email: "" }; });
    var list = Object.keys(rows).map(function (k) { var x = rows[k]; x.b = info[k] || { name: k }; x.s = by[k]; return x; }).filter(function (x) { return x.s; });
    // Only businesses with some activity in the report month get a report (Todd, 2026-11-09). A report of all zeros helps no one.
    function active(x) { var m = x.s.lastMonth || {}; return Object.keys(m).some(function (k) { return m[k] > 0; }); }
    var quiet = list.filter(function (x) { return !active(x); });
    list = list.filter(active)
      .sort(function (a, z) { return (sent[a.slug] === ym) - (sent[z.slug] === ym) || a.b.name.localeCompare(z.b.name); });

    function reportLink(x) { return SITE + "stats?b=" + x.slug + "&key=" + x.s.key; } // Todd's own view; never emailed
    function draw() {
      var done = list.filter(function (x) { return sent[x.slug] === ym; }).length;
      box.innerHTML = '<h2 class="month-head"><span class="stripe-mini"></span>Monthly reports: ' + monthName(ym) + ' (' + done + ' of ' + list.length + ' sent)</h2>' +
        '<p class="risk" style="margin-bottom:16px">Owners and paying businesses get their numbers every month. Email report shows you the email first. Nothing goes out until you press Send. It comes from todd@coachellavalleyspotlight.com, with a copy to you.' +
        (quiet.length ? ' Only listings with activity in ' + monthName(ym) + ' are shown; ' + quiet.length + ' had none (' + quiet.map(function (x) { return esc(x.b.name); }).join(", ") + ').' : "") + '</p>' +
        '<div class="table-scroll"><table class="stats-table"><thead><tr><th>Business</th><th>' + monthName(ym) + '</th><th>Send to</th><th></th></tr></thead><tbody>' +
        list.map(function (x) {
          var m = x.s.lastMonth, isSent = sent[x.slug] === ym;
          var tag = x.b.postcard ? '<span class="adm-tag">Postcard</span>' : (x.b.premium || x.b.featured) ? '<span class="adm-tag">Premium</span>' : '<span class="adm-tag adm-tag-c">Owner</span>';
          return '<tr' + (isSent ? ' style="opacity:.55"' : "") + '><td><strong>' + esc(x.b.name) + '</strong>' + tag + '</td><td>' + m.impression + ' seen &middot; ' + m.profile + ' profile &middot; ' + ((m.call || 0) + (m.website || 0)) + ' reached out</td>' +
            '<td>' + (x.email ? esc(x.who) + '<br>' + esc(x.email) : '<em>No email on file</em>') + '</td>' +
            '<td><button type="button" class="btn' + (isSent ? " btn-ghost" : "") + '" data-report="' + esc(x.slug) + '">' + (isSent ? "Sent &#10003; again?" : "Email report") + '</button> <a href="' + esc(reportLink(x)) + '" target="_blank" rel="noopener">Report</a></td></tr>';
        }).join("") + '</tbody></table></div>';
    }
    function post(data) {
      return fetch(API + "/admin/report", { method: "POST", body: JSON.stringify(Object.assign({ key: admin, ym: ym }, data)) })
        .then(function (r) { return r.json().then(function (d) { d.status = r.status; return d; }); });
    }
    function open(x) {
      var dlg = document.createElement("dialog"), last = null, seq = 0, timer, busy = false;
      dlg.className = "rep-dlg";
      dlg.setAttribute("aria-label", "Email report to " + x.b.name);
      dlg.innerHTML = '<style>.rep-dlg{width:min(1040px,calc(100vw - 24px));max-width:none;max-height:calc(100vh - 24px);padding:0;border:0;border-radius:16px;background:var(--paper);color:var(--ink)}.rep-dlg::backdrop{background:rgba(34,28,24,.55)}' +
        '.rep-grid{display:grid;grid-template-columns:330px 1fr;height:min(820px,calc(100vh - 24px))}.rep-side{padding:24px;overflow:auto}.rep-side h3{margin:0 0 16px}.rep-side label{display:block;margin:0 0 14px;font-size:14px;font-weight:600}.rep-side input,.rep-side select,.rep-side textarea{display:block;width:100%;margin-top:4px;padding:10px;font:inherit;font-weight:400;border:1px solid var(--line);border-radius:8px;background:#fff;color:var(--ink)}' +
        '.rep-side p{font-size:14px;margin:0 0 14px}.rep-warn{padding:10px 12px;border-radius:8px;background:#fbe9d3}.rep-acts{display:flex;flex-wrap:wrap;gap:8px}.rep-grid iframe{width:100%;height:100%;border:0;background:#f5ede1}' +
        '@media (max-width:760px){.rep-grid{display:block;height:auto}.rep-side{overflow:visible}.rep-grid iframe{height:620px}}</style>' +
        '<div class="rep-grid"><form class="rep-side" novalidate><h3>' + esc(x.b.name) + '</h3>' +
        '<label>Numbers for<select name="period"><option value="month">' + monthName(ym) + '</option><option value="mailed">Since their card mailed</option></select></label>' +
        '<label>Send to<input name="to" type="email" autocomplete="off" value="' + esc(x.email) + '"></label>' +
        '<label>Hi ...<input name="name" autocomplete="off" value="' + esc(x.who) + '"></label>' +
        '<label>Personal note (optional)<textarea name="note" rows="5" maxlength="1500"></textarea></label>' +
        '<div data-warn></div><p data-msg role="status"></p><div class="rep-acts"><button type="submit" class="btn" disabled>Send report</button><button type="button" class="btn btn-ghost" data-test disabled>Send test to me</button><button type="button" class="btn btn-ghost" data-close>Close</button></div></form>' +
        '<iframe title="Email preview" sandbox=""></iframe></div>';
      document.body.appendChild(dlg);
      var f = dlg.querySelector("form"), msg = dlg.querySelector("[data-msg]"), warn = dlg.querySelector("[data-warn]"), frame = dlg.querySelector("iframe"), send = f.querySelector("[type=submit]"), test = dlg.querySelector("[data-test]");
      function vals() { return { slug: x.slug, period: f.period.value, to: f.to.value.trim(), name: f.name.value.trim(), note: f.note.value }; }
      function lock(on) { send.disabled = test.disabled = on || !last; }
      // What is on screen must be what gets sent, so Send stays off until the preview matches the form.
      function refresh() {
        var n = ++seq; last = null; lock(true); msg.textContent = "Loading the email…";
        post(Object.assign(vals(), { op: "preview" })).then(function (d) {
          if (n !== seq || !dlg.isConnected) return;
          if (d.error) { msg.textContent = d.error; frame.srcdoc = ""; warn.innerHTML = ""; return; }
          last = d; frame.srcdoc = d.html; msg.textContent = "Subject: " + d.subject;
          f.period.options[1].disabled = !d.canMailed;
          var w = [];
          if (d.sentAt) w.push("Already sent " + new Date(d.sentAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + ". Sending again emails them twice.");
          if (d.early) w.push(d.early + pl(d.early, " scan", " scans") + " from before mail day (" + d.firstMail + ") left out. If you told them a higher number, explain it in the note.");
          if (d.dnc) w.push("This lead is marked Do Not Contact (" + d.dnc + "). It can't be sent.");
          if (!d.canSend) w.push("Email sending isn't set up.");
          warn.innerHTML = w.map(function (s) { return '<p class="rep-warn">' + esc(s) + '</p>'; }).join("");
          send.textContent = d.sentAt ? "Send again" : "Send report";
          lock(false); if (d.dnc || !d.canSend) send.disabled = true; if (!d.canSend) test.disabled = true;
        }).catch(function () { if (n === seq) msg.textContent = "Couldn't load the email. Check your connection, then change any field to try again."; });
      }
      f.addEventListener("input", function () { if (busy) return; seq++; last = null; lock(true); clearTimeout(timer); timer = setTimeout(refresh, 500); });
      function go(op) {
        if (busy || !last) return;
        if (op === "send" && !/^[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}$/i.test(f.to.value.trim())) { msg.textContent = "Enter one valid email address."; f.to.focus(); return; }
        var v = Object.assign(vals(), { op: op, again: !!last.sentAt }), fields = [].slice.call(f.elements).filter(function (el) { return el.name; });
        busy = true; lock(true); fields.forEach(function (el) { el.disabled = true; }); msg.textContent = "Sending…";
        post(v).then(function (d) {
          if (d.ok && op === "send") {
            if (v.period === "month") markSent(x.slug, ym);
            msg.textContent = "Sent to " + d.to + ". A copy is on its way to you." + (d.logged === false ? " It couldn't be logged on the lead, so add that by hand." : "");
            draw(); return;
          }
          msg.textContent = d.ok ? "Test sent to " + d.to + "." : d.error || "It didn't send."; unlock();
          if (!d.ok && d.sentAt) refresh();
        }).catch(function () { msg.textContent = op === "send" ? "No answer from the server, so it may or may not have sent. Check your Zoho inbox for the copy before trying again." : "No answer from the server."; if (op !== "send") unlock(); });
        function unlock() { busy = false; fields.forEach(function (el) { el.disabled = false; }); lock(false); }
      }
      f.addEventListener("submit", function (e) { e.preventDefault(); go("send"); });
      // Enter in a text box must not send the email.
      f.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });
      test.addEventListener("click", function () { go("test"); });
      dlg.querySelector("[data-close]").addEventListener("click", function () { dlg.close(); });
      dlg.addEventListener("close", function () { seq++; clearTimeout(timer); dlg.remove(); });
      dlg.showModal(); refresh();
    }
    box.addEventListener("click", function (e) {
      var a = e.target.closest("[data-report]"); if (!a) return;
      var x = list.filter(function (y) { return y.slug === a.dataset.report; })[0]; if (x) open(x);
    });
    draw();
    j(API + "/admin/reports?key=" + encodeURIComponent(admin) + "&ym=" + ym + "&slugs=" + list.map(function (x) { return x.slug; }).join(",")).then(function (d) {
      if (!d || !d.sent) return;
      Object.keys(d.sent).forEach(function (s) { sent[s] = ym; });
      list.forEach(function (x) { var c = d.contacts[x.slug]; if (c) { x.email = x.email || c.email; x.who = x.who || c.name; } });
      draw();
    });
  });
})();
