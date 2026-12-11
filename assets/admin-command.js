/* Spotlight HQ: Command center (2026-12-06). The first thing Todd sees in HQ.
   (Order since 2026-12-06 pm: Where the business stands first, then Needs you, the team, who's doing what. The old
   Overview page was folded in here: directory + visitor numbers, and the Sales cockpit's headline and "Do today".)
   1. Needs you: approvals waiting on Todd (Approve / Not now, saved for the team), then his to-dos and today's calls,
      then live checks from the site (ad proofs, inbox, claims).
   2. Where the business stands: the $5,000/month goal by month (CRO ledger) and the cards being sold now (live board,
      campaign money lines, ad artwork).
   3. The team: who reports to whom (Jetsons names), what each person is doing, open items per person.
   4. Who's doing what: every open item, filterable by person.
   Team data is the Chief of Staff's snapshot (01-plan/chief-of-staff/publish_dashboard.py → GET /admin/team, admin key).
   Needs assets/admin-hq.js (window.HQ). Loads before admin-nav.js so the shell can find #cc-admin. */
(function () {
  var HQ = window.HQ; if (!HQ) return;
  var esc = HQ.esc, ic = HQ.icons;
  var box = document.createElement("div"); box.id = "cc-admin";
  document.getElementById("st-out").before(box);
  // Team page (2026-12-10, Todd): Needs you, The team, Who's doing what and the Staff activity log are the same for
  // every area, so they moved off the Command center onto their own sidebar page (#team, panel #team-admin).
  // Both panels share one state and one set of click handlers (on() / q() / inside() below).
  var tbox = document.createElement("div"); tbox.id = "team-admin";
  box.after(tbox);
  function on(t, f, c) { box.addEventListener(t, f, c); tbox.addEventListener(t, f, c); }
  function q(sel) { return box.querySelector(sel) || tbox.querySelector(sel); }
  function inside(el) { return !!el && (box.contains(el) || tbox.contains(el)); }

  var st = { team: null, published: null, decisions: [], lines: null, board: null, ads: null, err: null, filter: "all", attach: {} };
  var DAY = 864e5;
  function today() { var t = new Date(); t.setHours(0, 0, 0, 0); return t; }
  function d(s) { return s ? new Date(s + "T12:00:00") : null; }
  function days(s) { return s ? Math.round((d(s) - today() - 12 * 36e5) / DAY) : null; }
  function short(s) { return s ? d(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; }
  function when(s) {
    var n = days(s); if (n == null) return "";
    if (n < 0) return '<span class="cc-late">' + (-n) + " day" + (n === -1 ? "" : "s") + " late</span>";
    if (n === 0) return '<span class="cc-due">Today</span>';
    if (n === 1) return '<span class="cc-due">Tomorrow</span>';
    return n <= 7 ? "In " + n + " days" : short(s);
  }
  function usd(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function j(u) { return fetch(u).then(function (r) { return r.json(); }); }

  // ---- Data ----
  function loadTeam() {
    return j(HQ.TRACKER + "/admin/team?key=" + encodeURIComponent(HQ.key)).then(function (r) {
      if (r.error) throw new Error(r.error);
      st.team = r.team; st.published = r.published_at; st.decisions = r.decisions || []; draw();
    }).catch(function (e) { st.err = e.message || "Couldn't load the team"; draw(); });
  }
  loadTeam();
  j(HQ.TRACKER + "/admin/campaigns?key=" + encodeURIComponent(HQ.key)).then(function (r) { st.lines = r.lines || []; draw(); }).catch(function () { st.lines = []; draw(); });
  j(HQ.SPOTS + "/api/admin/ads/summary?key=" + encodeURIComponent(HQ.key)).then(function (r) { st.ads = r.cards || []; draw(); }).catch(function () { st.ads = []; draw(); });
  j(HQ.TRACKER + "/visitors?v=" + Date.now()).then(function (r) { st.vis = r; draw(); }).catch(function () {});
  // ---- Call log (2026-12-08): each call on Todd's list can be logged straight onto its lead (POST /leads logActivity,
  // the same save as the Leads page's "Log activity"), so the result, notes, next step and follow-up land in the tracker. ----
  var OUTCOMES = ["Talked - interested", "Talked - not interested", "Talked - call back", "Left voicemail", "No answer", "Gatekeeper - call back", "Wrong number"];
  st.leads = null; st.statuses = []; st.callOpen = null; st.callDraft = {}; st.callSaved = {};
  function leadsApi(fn) {
    var args = [].slice.call(arguments, 1);
    return fetch(HQ.TRACKER + "/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fn: fn, args: args, key: HQ.key }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "Something went wrong."); return d.result; }); });
  }
  function leadObj(H, r) { var o = { id: r.row }; H.forEach(function (h, i) { o[h] = r.v[i] || ""; }); return o; }
  function loadLeads() {
    return leadsApi("getData").then(function (d) {
      st.leadH = d.headers; st.leads = d.rows.map(function (r) { return leadObj(d.headers, r); });
      st.statuses = (d.statuses || []).map(function (x) { return x.name; }); st.leadToday = d.today; draw();
    }).catch(function () { st.leads = []; draw(); });
  }
  loadLeads();
  function dkey(n) { return String(n || "").toLowerCase().replace(/\b(the|inc|llc|co)\b/g, "").replace(/[^a-z0-9]/g, ""); }
  function tens(t) { return (String(t || "").match(/\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/g) || []).map(function (x) { return x.replace(/\D/g, "").slice(-10); }); }
  function leadById(id) { return (st.leads || []).filter(function (l) { return String(l.id) === String(id); })[0] || null; }
  // Which lead a call is about: the lead id if the list gives one, then the phone number, then the business name.
  function leadFor(c) {
    if (!st.leads) return null;
    var key = c.who, pick = st.callDraft[key] && st.callDraft[key].lead;
    if (pick) return leadById(pick);
    if (c.lead) { var byId = leadById(c.lead); if (byId) return byId; }
    var ph = tens(c.phone);
    if (ph.length) { var m = st.leads.filter(function (l) { return tens(l.Phone).some(function (x) { return ph.indexOf(x) > -1; }); }); if (m.length === 1) return m[0]; }
    var w = dkey(c.who);
    var n = st.leads.filter(function (l) { var k = dkey(l.Business); return k.length >= 4 && w.indexOf(k) > -1; });
    if (n.length > 1) { n.sort(function (a, b) { return dkey(b.Business).length - dkey(a.Business).length; }); }
    return n[0] || null;
  }
  function addDays(n) { var t = new Date(); t.setDate(t.getDate() + n); return t.toLocaleDateString("en-CA"); }
  function callForm(c, lead) {
    var key = c.who, dr = st.callDraft[key] = st.callDraft[key] || {};
    if (!dr.outcome) dr.outcome = OUTCOMES[0];
    if (lead && !dr.filled) { dr.filled = true; if (dr.next == null) dr.next = lead["Next Step"]; if (dr.fu == null) dr.fu = String(lead["Follow-up Date"] || "").slice(0, 10); }
    var opts = function (list, val, blank) { return (blank ? '<option value="">' + blank + "</option>" : "") + list.map(function (o) { return "<option" + (o === val ? " selected" : "") + ">" + esc(o) + "</option>"; }).join(""); };
    return '<div class="cc-calllog" data-call-form="' + esc(key) + '">' +
      (lead ? '<p class="cc-calllog-lead">Saves to the lead <b>' + esc(lead.Business) + "</b> (#" + lead.id + ')' + (c.lead ? "" : ' · <a href="#" data-call-change>Not this one?</a>') + "</p>"
        : '<label class="full">Which lead?<input list="cc-lead-names" data-cf="leadName" placeholder="Type the business name" value="' + esc(dr.leadName || "") + '"></label>') +
      '<label>Result<select data-cf="outcome">' + opts(OUTCOMES, dr.outcome) + "</select></label>" +
      '<label>Change status<select data-cf="status">' + opts(st.statuses, dr.status, "(leave as is)") + "</select></label>" +
      '<label class="full">Notes from the call<textarea data-cf="note" rows="3" placeholder="What did they say? e.g. talked to Brittney, paying the link today">' + esc(dr.note) + "</textarea></label>" +
      '<label class="full">Next step<input data-cf="next" value="' + esc(dr.next || "") + '" placeholder="e.g. Call back Thursday about the Jan 21 card"></label>' +
      '<label>Follow up on<input type="date" data-cf="fu" value="' + esc(dr.fu || "") + '"></label>' +
      '<span class="cc-calllog-quick"><button type="button" data-fu="1">Tomorrow</button><button type="button" data-fu="3">3 days</button><button type="button" data-fu="7">1 week</button><button type="button" data-fu="">No follow-up</button></span>' +
      '<div class="cc-calllog-bar"><button type="button" class="hq-btn" data-call-save>Save to lead</button><button type="button" class="hq-btn ghost" data-call-cancel>Cancel</button></div></div>';
  }
  // The Sales cockpit (its own section now) draws its headline and "Do today" list later; mirror them here when it does.
  var ckT = 0, ckSeen = "";
  function watchCockpit() {
    var ck = document.getElementById("cockpit-admin"); if (!ck || !("MutationObserver" in window)) return;
    new MutationObserver(function () { clearTimeout(ckT); ckT = setTimeout(function () { var sig = cockpitSig(); if (sig !== ckSeen) { ckSeen = sig; draw(); } }, 250); }).observe(ck, { childList: true, subtree: true, characterData: true });
  }
  function cockpitSig() { var ck = document.getElementById("cockpit-admin"); return ck ? ((ck.querySelector(".ck-headline") || {}).textContent || "") + "|" + [].map.call(ck.querySelectorAll(".ck-todo li"), function (li) { return li.textContent; }).join("|") : ""; }
  setTimeout(watchCockpit, 0);
  // The board: its own read on load, then live updates whenever the Postcard board panel changes a spot.
  j(HQ.SPOTS + "/api/admin/board?key=" + encodeURIComponent(HQ.key)).then(function (r) { if (r && r.cards && !st.board) { st.board = r; draw(); } }).catch(function () {});
  var prev = window.HQ_BOARD_CHANGED;
  window.HQ_BOARD_CHANGED = function (b) { if (b && b.cards) { st.board = b; draw(); } if (prev) prev(b); };

  // ---- People ----
  var COLORS = { todd: "#1c1713", cos: "#c9667a", cro: "#2f7a5d", hos: "#3b5bdb", cmo: "#d9552b", adprod: "#16849a", success: "#a8439a" };
  function member(id) { return ((st.team && st.team.members) || []).filter(function (m) { return m.id === id; })[0]; }
  function initials(n) { return String(n || "?").replace(/[^A-Za-z .]/g, "").split(/[ .]+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join("").toUpperCase(); }
  function color(m) { return COLORS[m.id] || (m.board ? "#5b4a7a" : m.reports_to === "cmo" ? "#e07a4f" : "#6f6359"); }
  function avatar(m, size) { return '<i class="cc-av" style="background:' + color(m) + (size ? ";width:" + size + "px;height:" + size + "px;font-size:" + Math.round(size * .38) + "px" : "") + '">' + esc(initials(m.name)) + "</i>"; }
  function who(id) { var m = member(id); return m ? m.name : id; }
  var STATUS = { "on-track": ["On track", "ok"], waiting: ["Waiting", "wait"], blocked: ["Blocked", "bad"], idle: ["On call", "idle"] };
  function pill(s) { var x = STATUS[s] || STATUS.idle; return '<span class="cc-pill ' + x[1] + '">' + x[0] + "</span>"; }
  function itemsFor(id) { return ((st.team && st.team.items) || []).filter(function (i) { return i.owners.indexOf(id) > -1; }); }
  function approvalsFrom(id) { return ((st.team && st.team.approvals) || []).filter(function (a) { return a.from === id && !answer(a.id); }); }

  // Todd's latest answer per approval id
  // A "comment" on an approval is "Ask for changes" (2026-12-08); on a to-do it's just a note, so it doesn't answer it.
  function answer(id) { return st.decisions.filter(function (x) { return x.item === id && (x.decision !== "comment" || id.indexOf("todo:") !== 0); })[0] || null; }

  // To-do items have no id in OPEN-ITEMS.md, so the id is made from the item's words (Rosie matches by the title).
  function todoId(text) { return "todo:" + String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70); }
  function doneOf(id) { return st.decisions.filter(function (x) { return x.item === id && x.decision === "done"; })[0] || null; }
  // Only notes Rosie hasn't picked up yet (Todd, 2026-12-08: once she has it, it leaves the list).
  function notesOf(id) { return st.decisions.filter(function (x) { return x.item === id && x.decision === "comment" && !x.acked; }).slice().reverse(); }
  // Files on a note (2026-12-08): kept by the tracker; the link opens it with the admin key.
  var FILE_MAX = 10 * 1024 * 1024;
  function fileUrl(f) { return HQ.TRACKER + "/admin/team/file?id=" + f.id + "&key=" + encodeURIComponent(HQ.key); }
  function kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function filesHtml(files) {
    return (files || []).map(function (f) { return ' <a class="cc-file" href="' + fileUrl(f) + '" target="_blank" rel="noopener">&#128206; ' + esc(f.name) + "</a>"; }).join("");
  }
  function chipsHtml(id) {
    return (st.attach[id] || []).map(function (f, i) { return '<span class="cc-chip">&#128206; ' + esc(f.name || "pasted image") + " <small>" + kb(f.size) + '</small><button type="button" data-todo-unattach="' + i + '" aria-label="Remove file">&times;</button></span>'; }).join("");
  }
  function addFiles(id, list) {
    var cur = (st.attach[id] || []).slice();
    [].forEach.call(list || [], function (f) { if (cur.length < 5) cur.push(f); else HQ.toast("Up to 5 files at a time."); });
    if (cur.reduce(function (t, f) { return t + f.size; }, 0) > FILE_MAX) HQ.toast("That's too big. Files can be 10 MB in all.");
    else st.attach[id] = cur;
    var el = q('[data-todo="' + id + '"] .cc-chips'); if (el) el.innerHTML = chipsHtml(id);
  }
  function readFiles(files) {
    return Promise.all((files || []).map(function (f) {
      return new Promise(function (ok, bad) {
        var r = new FileReader();
        r.onload = function () { ok({ name: f.name || "pasted-image.png", type: f.type || "", data: String(r.result).split(",")[1] || "" }); };
        r.onerror = function () { bad(new Error("Couldn't read " + f.name)); };
        r.readAsDataURL(f);
      });
    }));
  }
  function notesHtml(list) {
    return list.map(function (n) {
      return '<small class="cc-todo-note"><b>You:</b> ' + esc(n.note) + filesHtml(n.files) + " <i>" + short(n.decided_at.slice(0, 10)) + " · " + (n.acked ? who("cos") + " has it" : who("cos") + " picks it up within 5 minutes" + ' · <a href="#" data-todo-undo="' + n.id + '">Undo</a>') + "</i></small>";
    }).join("");
  }
  function noteBox(id, d, ph) {
    if (d) return "";
    if (st.noteOpen !== id && id !== "todo:general") return '<a href="#" class="cc-todo-add" data-todo-note>Note for the team</a>';
    return '<span class="cc-todo-form"><input type="text" maxlength="600" placeholder="' + esc(ph || "What should the team do?") + '" aria-label="Note for the team">' +
      '<label class="hq-btn sm ghost cc-attach" title="Attach a file or screenshot (you can also paste one into the box)">&#128206; Attach<input type="file" multiple data-todo-file hidden></label>' +
      '<button type="button" class="hq-btn sm" data-todo-send>Send</button></span><span class="cc-chips">' + chipsHtml(id) + "</span>";
  }

  // ---- 1. Needs you ----
  function needsYou() {
    var T = st.team, apps = (T && T.approvals) || [];
    var open = apps.filter(function (a) { return !answer(a.id); }).sort(function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : 1; });
    var answered = apps.filter(function (a) { return answer(a.id); });
    var todo = ((T && T.items) || []).filter(function (i) { return i.owners.indexOf("todd") > -1; }).sort(function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : 1; });
    var calls = T && T.calls;

    // live checks from the other panels (read from their DOM, like the sidebar badges)
    var live = [];
    var art = document.querySelectorAll("#advertisers-admin [data-todo]").length;
    if (art) live.push({ href: "#advertisers", icon: ic.edit, text: art + " ad" + (art > 1 ? "s" : "") + " need artwork or a proof" });
    // the Sales cockpit's "Do today" (inbox, claims, booking deadlines, expiring offers, follow-ups due, fixes)
    [].forEach.call(document.querySelectorAll("#cockpit-admin .ck-todo li"), function (li) {
      if (li.hidden || !li.textContent.trim()) return;
      var a = li.querySelector("a[href]"), href = a ? a.getAttribute("href") : "#cockpit";
      if (/^#(cockpit-admin|ck-)/.test(href)) href = "#cockpit";
      live.push({ href: href, icon: /fix/i.test(li.innerHTML) ? ic.shield : ic.bolt, text: esc(li.textContent.replace(/\s+/g, " ").replace(/[→\u2192]\s*$/, "").trim()) });
    });
    (st.ads || []).forEach(function (c) {
      var appr = (c.counts && c.counts.approved) || 0, dl = days(c.deadline);
      if (c.paid && appr >= c.paid && dl != null && dl >= -1 && dl <= 3) live.push({ href: "#advertisers", icon: ic.card, text: "All " + c.paid + " paid ads on " + esc(c.name) + " are approved. Send the print files (artwork due " + short(c.deadline) + ")", hot: true });
    });

    var appHtml = open.length ? open.map(function (a) {
      var f = member(a.from) || { name: a.from, id: a.from };
      return '<div class="cc-app" data-app="' + esc(a.id) + '"><div class="cc-app-main">' + avatar(f, 30) +
        '<div><div class="cc-app-from"><b>' + esc(f.name) + "</b> " + esc(f.title || "") + " · asked " + short(a.since) + (a.due ? " · decide by " + short(a.due) + " (" + when(a.due) + ")" : "") + "</div>" +
        "<p>" + esc(a.what) + "</p>" + (a.where ? '<small class="cc-where">Details: ' + esc(a.where) + "</small>" : "") +
        // Emails (2026-12-08): Todd reads the exact draft here. Approving the draft is his OK to send exactly that.
        (a.draft ? '<details class="cc-draft"' + (st.draftOpen === a.id ? " open" : "") + ' data-draft="' + esc(a.id) + '"><summary>Read the draft</summary><div class="cc-draft-body">' + esc(a.draft) + "</div></details>" : "") + "</div></div>" +
        '<div class="cc-app-act"><input type="text" placeholder="' + (a.draft ? "What should change? (needed for Ask for changes)" : "Note for the team (optional)") + '" aria-label="Note for the team" maxlength="600">' +
        (a.draft ? '<button type="button" class="hq-btn accent" data-decide="approved">Approve &amp; send</button><button type="button" class="hq-btn" data-decide="comment">Ask for changes</button>'
          : '<button type="button" class="hq-btn accent" data-decide="approved">Approve</button>') +
        '<button type="button" class="hq-btn ghost" data-decide="not-now">Not now</button></div></div>';
    }).join("") : '<div class="cc-empty">' + (T ? "Nothing is waiting on your yes right now." : "Loading…") + "</div>";

    var ansHtml = answered.length ? '<details class="cc-answered"><summary>' + answered.length + " you've answered (Rosie picks these up within 5 minutes)</summary>" + answered.map(function (a) {
      var x = answer(a.id);
      return '<div class="cc-ans"><span class="cc-pill ' + (x.decision === "approved" ? "ok" : "wait") + '">' + (x.decision === "approved" ? (a.draft ? "Approved to send" : "Approved") : x.decision === "done" ? "Done" : x.decision === "comment" ? "Changes asked" : "Not now") + "</span><span>" + esc(a.what) + (x.note ? ' <em>“' + esc(x.note) + "”</em>" : "") + "</span><small>" + (x.acked ? who(a.from) + " has it" : "Waiting for " + who("cos") + " (within 5 minutes)") + ' · <a href="#" data-undo="' + esc(a.id) + '">Change</a></small></div>';
    }).join("") + "</details>" : "";

    // Todd's to-do list (2026-12-07): the checkbox sends a "done" answer and "Note for the team" sends a "comment",
    // both through /admin/team like the approval buttons. Rosie picks them up within 5 minutes (01-plan/chief-of-staff/dashboard_watch.py).
    // The "Anything else for the team?" box sits above the list (Todd, 2026-12-08).
    var todoHtml = '<li class="cc-todo-gen" data-todo="todo:general"><span></span><div>' + noteBox("todo:general", null, "Anything else for the team?") + notesHtml(notesOf("todo:general")) + "</div><em></em></li>" +
      (todo.length ? todo.map(function (i) {
      var id = todoId(i.item), d = doneOf(id), notes = notesOf(id);
      return '<li class="' + (d ? "cc-done" : "") + '" data-todo="' + esc(id) + '"><button type="button" class="cc-check' + (d ? " on" : "") + '" data-todo-done aria-pressed="' + (d ? "true" : "false") + '" aria-label="' + (d ? "Marked done" : "Mark done") + ": " + esc(i.item) + '"' + (d ? " disabled" : "") + "></button>" +
        "<div><b>" + esc(i.item) + "</b>" + (i.notes ? "<small>" + esc(i.notes) + "</small>" : "") +
        (d ? '<small class="cc-todo-st">Marked done ' + short(d.decided_at.slice(0, 10)) + " · " + (d.acked ? who("cos") + " has moved it" : who("cos") + " takes it off your list within 5 minutes" + ' · <a href="#" data-todo-undo="' + d.id + '">Undo</a>') + "</small>" : "") +
        notesHtml(notes) + noteBox(id, d) + "</div><em>" + when(i.due) + "</em></li>";
    }).join("") : '<li class="cc-empty">Nothing on your list.</li>');

    var callsHtml = calls && calls.calls && calls.calls.length ? '<div class="cc-calls"><h4>Calls from ' + esc(who("hos")) + " <small>" + esc(calls.date === (st.team && st.team.generated) ? "today" : "list from " + short(calls.date)) + "</small></h4>" + calls.calls.map(function (c) {
      var tel = (tens(c.phone)[0] || (c.phone || "").replace(/[^\d+]/g, "")), lead = leadFor(c), saved = st.callSaved[c.who];
      var loggedToday = lead && st.leadToday && String(lead["Last Contacted"]).slice(0, 10) === st.leadToday;
      var status = saved ? '<span class="cc-calllog-ok">Saved to ' + esc(saved.business) + ": " + esc(saved.outcome) + (saved.fu ? " · follow up " + short(saved.fu) : "") + "</span>"
        : loggedToday ? '<span class="cc-calllog-ok">Logged today' + (lead["Phone Status"] ? ": " + esc(lead["Phone Status"]) : "") + "</span>" : "";
      var open = st.callOpen === c.who;
      // Line 1: who, then the number and Log call on the right. Line 2 on: why, what to say, any other numbers, what was logged.
      var nums = tens(c.phone), shown = nums.length ? "(" + nums[0].slice(0, 3) + ") " + nums[0].slice(3, 6) + "-" + nums[0].slice(6) : c.phone;
      var extra = nums.length && String(c.phone).replace(/\(?\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}/, "").replace(/[\s()]/g, "") ? c.phone : "";
      return '<div class="cc-call' + (saved || loggedToday ? " cc-call-done" : "") + '" data-call="' + esc(c.who) + '"><div class="cc-call-top"><b>' + esc(c.who) + "</b>" +
        '<div class="cc-call-act">' + (tel ? '<a class="hq-btn ghost" href="tel:' + tel + '" title="' + esc(c.phone) + '">' + esc(shown) + "</a>" : "") +
        (st.leads ? '<button type="button" class="hq-btn' + (open ? " ghost" : "") + '" data-call-open>' + (open ? "Close" : saved || loggedToday ? "Log again" : "Log call") + "</button>" : "") + "</div></div>" +
        '<div class="cc-call-body">' + (extra ? '<small class="cc-call-phones">Phone: ' + esc(extra) + "</small>" : "") + "<small>" + esc(c.why) + "</small>" + (c.say ? '<q>' + esc(c.say.replace(/^"|"$/g, "")) + "</q>" : "") + status + "</div>" +
        (open ? callForm(c, lead) : "") + "</div>";
    }).join("") + '<datalist id="cc-lead-names">' + (st.leads || []).map(function (l) { return '<option value="' + esc(l.Business) + '">'; }).join("") + "</datalist></div>" : "";

    return '<section class="cc-needs"><div class="cc-sec-h"><h2><span class="cc-orbit" aria-hidden="true"></span>Needs you</h2><p>Approvals first, then your list. Everything else the team is handling.</p></div>' +
      '<div class="cc-needs-grid"><div class="cc-card cc-apps"><h3><span class="cc-count' + (open.length ? " hot" : "") + '">' + open.length + "</span>Waiting for your approval</h3>" + appHtml + ansHtml + "</div>" +
      '<div class="cc-card"><h3><span class="cc-count">' + todo.length + "</span>Your to-do list</h3><ul class=\"cc-todo\">" + todoHtml + "</ul>" + callsHtml +
      (live.length ? '<div class="cc-live"><h4>From the site <a href="#cockpit">Sales cockpit &rarr;</a></h4>' + live.map(function (x) { return '<a href="' + x.href + '"' + (x.hot ? ' class="hot"' : "") + ">" + x.icon + "<span>" + x.text + "</span></a>"; }).join("") + "</div>" : "") +
      "</div></div></section>";
  }

  // ---- 2. Where the business stands ----
  // Area (More Views Pro HQ, 2026-12-10, Todd): the goal chart shows only the picked area's cards. The CRO ledger tags
  // each sale and card bill with its route, and the team snapshot splits every month by route (months[].routes).
  // Fixed costs have no route, so they're left out of an area's numbers. An area's routes are the ones its own
  // data files name (same rule as admin-board.js). Money set aside stays shared (one set of accounts for all areas).
  var AREA_ROUTES = null;
  if (window.HQ_SITE) {
    AREA_ROUTES = {};
    (window.CVS_ROUTES || []).forEach(function (c) { AREA_ROUTES[c.id] = 1; });
    (window.CVS_MAILINGS || []).forEach(function (m) { AREA_ROUTES[m.route] = 1; });
  }
  function inArea(route) { return !AREA_ROUTES || !route || !!AREA_ROUTES[route]; }
  function areaName() { return window.HQ_AREAS && window.HQ_AREAS[window.HQ_SITE] ? window.HQ_AREAS[window.HQ_SITE].name : ""; }
  function areaMonths(list) {
    if (!AREA_ROUTES) return list;
    return list.map(function (m) {
      if (!m.routes) return m; // older snapshot without the split: business numbers
      var o = { month: m.month, target: m.target, income: 0, costs: 0, fees: 0, unconfirmed: 0, profit: 0 };
      Object.keys(m.routes).forEach(function (r) {
        if (!AREA_ROUTES[r]) return;
        var x = m.routes[r]; ["income", "costs", "fees", "unconfirmed", "profit"].forEach(function (f) { o[f] += x[f] || 0; });
      });
      return o;
    });
  }
  function goalCard() {
    var T = st.team; if (!T) return '<div class="cc-card cc-goal"><h3>The goal</h3><div class="cc-empty">Loading…</div></div>';
    var split = AREA_ROUTES && (T.months || []).some(function (m) { return m.routes; });
    var months = areaMonths(T.months || []).filter(function (m) { return m.income || m.costs || m.target; });
    var max = Math.max.apply(null, months.map(function (m) { return Math.max(m.profit, m.target || 0); }).concat([T.goal.amount]));
    var nowKey = new Date().toISOString().slice(0, 7);
    var cur = months.filter(function (m) { return m.month === nowKey; })[0] || months.filter(function (m) { return m.income; }).slice(-1)[0];
    var next = months.filter(function (m) { return m.target && m.month > nowKey; })[0];
    var gm = d(T.goal.month + "-15"), left = Math.max(0, Math.round((gm - today()) / (30.4 * DAY)));
    var bars = months.map(function (m) {
      var h = Math.max(2, Math.round(Math.max(0, m.profit) / max * 100)), t = m.target ? Math.round(m.target / max * 100) : null;
      var label = new Date(m.month + "-15").toLocaleDateString("en-US", { month: "short" });
      var open = m.month >= nowKey && m.unconfirmed;
      return '<div class="cc-bar' + (m.month === nowKey ? " now" : "") + '" title="' + label + ": profit " + usd(m.profit) + (m.target ? " · target " + usd(m.target) : "") + (open ? " · not final yet" : "") + '">' +
        '<div class="cc-bar-col">' + (t != null ? '<i class="cc-tgt" style="bottom:' + t + '%"><span>' + usd(m.target) + "</span></i>" : "") + '<b style="height:' + (m.income ? h : 0) + '%"' + (open ? ' class="open"' : "") + "></b></div><small>" + label + "</small></div>";
    }).join("");
    return '<div class="cc-card cc-goal"><h3>' + esc(T.goal.label) + ' <a href="#mailings">Money &rarr;</a></h3>' +
      (split ? '<p class="cc-fine">' + esc(areaName() || "This area") + " only</p>" : "") +
      '<div class="cc-goal-top"><div><small>Profit ' + (cur ? new Date(cur.month + "-15").toLocaleDateString("en-US", { month: "long" }) : "") + (cur && cur.unconfirmed ? " (not final)" : "") + "</small><b>" + (cur ? usd(cur.profit) : "—") + "</b></div>" +
      (next ? "<div><small>Next target · " + new Date(next.month + "-15").toLocaleDateString("en-US", { month: "long" }) + "</small><b>" + usd(next.target) + "</b></div>" : "") +
      "<div><small>Months to the goal</small><b>" + left + "</b></div></div>" +
      '<div class="cc-bars">' + bars + "</div><p class=\"cc-fine\">" + (split ? "Bars are this area's card profit after printing, postage and estimated Stripe fees (" + esc(who("cro")) + "'s books). Fixed costs aren't tied to an area, so they're left out here. Lines are the whole business's monthly targets." : "Bars are profit after printing, postage, fixed costs and estimated Stripe fees (" + esc(who("cro")) + "'s books). Lines are the monthly targets.") + " A light bar isn't final yet.</p></div>";
  }

  function cardsInFlight() {
    var T = st.team, plan = (T && T.plan) || {}, b = st.board;
    var ms = (window.CVS_MAILINGS || []).filter(function (m) { return days(m.mail) >= 0; });
    function board(m) { return b && (b.cards || []).filter(function (c) { return c.route === m.route && c.mail === m.mail; })[0]; }
    var pick = ms.filter(function (m) {
      var c = board(m), active = c && (c.spots || []).some(function (s) { return s && (s.status === "Sold" || s.status === "pending"); });
      return active;
    });
    // plus the next lead card from the CRO's plan, if it isn't already there
    var lead = ms.filter(function (m) { return plan[m.mail] && plan[m.mail][0] === m.route; }).sort(function (a, b) { return a.mail < b.mail ? -1 : 1; })[0];
    if (lead && pick.indexOf(lead) < 0) pick.push(lead);
    pick = pick.sort(function (a, b) { return a.mail < b.mail ? -1 : 1; }).slice(0, 3);
    if (!b) return '<div class="cc-card"><h3>Cards being sold now</h3><div class="cc-empty">Loading the postcard board…</div></div>';
    var hl = (document.querySelector("#cockpit-admin .ck-headline") || {}).textContent || "";
    return '<div class="cc-card cc-cards"><h3>Cards being sold now <a href="#board">Postcard board &rarr;</a></h3>' + (hl ? '<p class="cc-headline">' + esc(hl) + "</p>" : "") + pick.map(function (m) {
      var c = board(m) || {}, spots = (c.spots || []).filter(Boolean);
      var sold = spots.filter(function (s) { return s.status === "Sold"; }), held = spots.filter(function (s) { return s.status === "pending"; });
      var paid = sold.reduce(function (n, s) { return n + ((s.paid && s.paid.amount) || 0); }, 0) / 100;
      var key = m.route + ":" + m.mail, inc = 0, exp = 0;
      (st.lines || []).forEach(function (l) { if (l.campaign !== key) return; if (l.kind === "income") inc += l.amount; else exp += l.amount; });
      inc /= 100; exp /= 100;
      var nine = m.format === "9x12", min = nine ? (m.minDollars || 3500) : (m.minSold || 8);
      var have = nine ? paid : sold.length, pct = Math.min(100, Math.round(have / min * 100));
      var ad = (st.ads || []).filter(function (a) { return a.route === m.route && a.mail === m.mail; })[0];
      var lead = plan[m.mail] && plan[m.mail][0] === m.route;
      var dl = days(m.deadline);
      return '<div class="cc-mail"><div class="cc-mail-h"><div><b>' + esc(m.name) + "</b>" + (lead ? '<span class="cc-pill ok">Lead card</span>' : "") + "<small>Mails " + short(m.mail) + " · " + esc(m.homes || "") + " · " + (nine ? "9 x 12" : "11 x 6") + "</small></div>" +
        '<div class="cc-mail-dl' + (dl != null && dl <= 3 ? " hot" : "") + '"><small>Artwork due</small><b>' + short(m.deadline) + "</b><small>" + (dl > 7 ? "In " + dl + " days" : when(m.deadline).replace(/<[^>]+>/g, "")) + "</small></div></div>" +
        '<div class="cc-prog"><i style="width:' + pct + '%"></i></div>' +
        '<div class="cc-mail-n"><span><b>' + (nine ? usd(paid) + "</b> paid of " + usd(min) + " minimum" : sold.length + "</b> spots sold" + (sold.length >= min ? " · minimum of " + min + " met, it mails" : " of " + min + " needed to mail")) + "</span>" +
        (held.length ? "<span>" + held.length + " on hold: " + esc(held.map(function (s) { return s.business; }).join(", ")) + "</span>" : "") + "</div>" +
        (inc || exp ? '<div class="cc-mail-m"><span>Income <b>' + usd(inc) + "</b></span><span>Costs <b>" + usd(exp) + "</b></span><span>Profit so far <b class=\"" + (inc - exp >= 0 ? "pos" : "neg") + '">' + (inc - exp < 0 ? "−" : "") + usd(Math.abs(inc - exp)) + "</b></span></div>" : "") +
        (ad && ad.ads ? '<div class="cc-mail-a">' + ic.edit + "<span>Artwork: " + ((ad.counts && ad.counts.approved) || 0) + " of " + ad.ads + " ads approved" + (ad.ads > ad.paid ? " (" + (ad.ads - ad.paid) + " not paid yet)" : "") + "</span></div>" : "") +
        "</div>";
    }).join("") + "</div>";
  }

  // ---- The CFO's set-aside accounts (01-plan/cfo/accounts.json via the team snapshot; Todd 2026-12-08) ----
  function money2(n) { return (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  // Card costs: Todd pays printing and postage straight from Stripe (2026-12-08), so this tile lists each card's bills.
  function cardCostsTile(a) {
    var cards = [], bills = a.bills.filter(function (b) { return inArea(b.route); });
    if (bills.length !== a.bills.length) {
      a = Object.assign({}, a, { bills: bills });
      a.to_pay = Math.round(bills.reduce(function (n, b) { return n + (b.paid ? 0 : b.amount); }, 0) * 100) / 100;
      a.paid_out = Math.round(bills.reduce(function (n, b) { return n + (b.paid ? b.amount : 0); }, 0) * 100) / 100;
    }
    a.bills.forEach(function (b) { var c = cards.filter(function (x) { return x.card === b.card && x.mail === b.mail; })[0]; if (!c) { c = { card: b.card, mail: b.mail, list: [] }; cards.push(c); } c.list.push(b); });
    var pill = a.to_pay > 0 ? '<span class="cc-pill wait">To pay ' + money2(a.to_pay) + "</span>" : '<span class="cc-pill ok">All paid</span>';
    return '<div class="cc-acct cc-acct-cards"><div class="cc-acct-h"><b>' + esc(a.name) + "</b>" + pill + "</div>" +
      '<div class="cc-acct-bal">' + money2(a.to_pay) + '<small class="cc-acct-unit"> still to pay</small></div>' +
      (cards.length ? cards.map(function (c) {
        return '<div class="cc-bills"><div class="cc-bills-h">' + esc(c.card) + " &middot; mails " + short(c.mail) + "</div>" + c.list.map(function (b) {
          return '<div class="cc-bill' + (b.paid ? " paid" : "") + '"><span>' + (b.paid ? "&#10003; " : "&#9675; ") + esc(b.what) + "</span><b>" + money2(b.amount) + "</b><small>" +
            (b.paid ? "Paid" + (b.from ? " from " + esc(b.from) : "") + " " + short(b.date) : "Due " + short(b.date) + (b.from ? ", from " + esc(b.from) : "")) + "</small></div>";
        }).join("") + "</div>";
      }).join("") : '<div class="cc-acct-sh">No card bills right now.</div>') +
      '<small class="cc-acct-p">Printing and postage for ' + (AREA_ROUTES ? esc(areaName() || "this area") + "'s" : "the") + ' cards in the mail now. Paid straight from Stripe.' + (a.paid_out ? " " + money2(a.paid_out) + " paid so far." : "") + "</small></div>";
  }
  function accountsCard() {
    var A = st.team && st.team.accounts; if (!A || !A.accounts) return "";
    var groups = [];
    A.accounts.forEach(function (a) { var g = groups.filter(function (x) { return x.name === a.group; })[0]; if (!g) { g = { name: a.group, list: [] }; groups.push(g); } g.list.push(a); });
    return '<div class="cc-card cc-accts"><h3>Money set aside <span class="cc-accts-by">' + (AREA_ROUTES ? "All areas · " : "") + 'kept by Mac</span></h3>' +
      '<p class="cc-accts-note">' + (AREA_ROUTES ? "These accounts are shared by every area, so they don't change when you switch areas (Card costs lists only this area's cards). " : "") + 'What\'s in each account is what you\'ve told Mac you moved. Tell him each time you put money in or take it out.</p>' +
      groups.map(function (g) {
        var sx = A.stripe && /More Views Pro/.test(g.name) ? A.stripe : null;
        var stripeTile = sx ? '<div class="cc-acct cc-acct-stripe"><div class="cc-acct-h"><b>Stripe</b><span class="cc-pill idle">As of ' + short(sx.as_of) + "</span></div>" +
          '<div class="cc-acct-bal">' + money2(sx.available) + "</div>" +
          '<div class="cc-acct-sh">Payments ' + money2(sx.payments_available) + ' ready to pay out' + (sx.payments_pending ? " + <b>" + money2(sx.payments_pending) + "</b> arriving " + short(sx.pending_date) : "") +
          '<small>Stripe money account ' + money2(sx.money_account_available) + (sx.money_account_outbound_pending ? " (" + money2(sx.money_account_outbound_pending) + " going out" + (sx.money_account_outbound_note ? ": " + esc(sx.money_account_outbound_note.split(";")[0]) : "") + ")" : "") + "</small></div>" +
          (sx.loan ? '<small class="cc-acct-p cc-acct-loan">Stripe Capital loan: about <b>' + money2(sx.loan.principal_left_about) + "</b> of " + money2(sx.loan.principal) + " left, plus a flat fee. " + sx.loan.withhold_rate_pct + "% of every payment goes to it.</small>" : "") +
          '<small class="cc-acct-p">Before the split into Card costs, Tax and Profit. Hosting clients pay into this account too. Ask Mac to refresh it.</small></div>' : "";
        return '<div class="cc-accts-g"><h4>' + esc(g.name) + '</h4><div class="cc-accts-row">' + stripeTile + g.list.map(function (a) {
          if (a.bills) return cardCostsTile(a);
          var gap = a.should != null ? Math.round((a.balance - a.should) * 100) / 100 : null;
          var state = !a.opened ? '<span class="cc-pill wait">Not opened yet</span>' : gap == null ? "" : gap >= 0 ? '<span class="cc-pill ok">On track</span>' : '<span class="cc-pill wait">Short ' + money2(-gap) + "</span>";
          return '<div class="cc-acct"><div class="cc-acct-h"><b>' + esc(a.name) + "</b>" + state + "</div>" +
            '<div class="cc-acct-bal">' + money2(a.balance) + "</div>" +
            (a.should != null ? '<div class="cc-acct-sh">Should have <b>' + money2(a.should) + '</b><small>' + esc(a.why) + "</small></div>" : "") +
            '<small class="cc-acct-p">' + esc(a.purpose) + (a.last ? " Last: " + money2(+a.last.amount) + " on " + short(a.last.date) + "." : "") + "</small></div>";
        }).join("") + "</div></div>";
      }).join("") + "</div>";
  }

  function statsStrip() {
    var dir = HQ.dir(), places = dir.filter(function (b) { return b.public; }).length, biz = dir.length - places;
    var prem = dir.filter(function (b) { return b.premium || b.featured; }).length, pc = dir.filter(function (b) { return b.postcard; }).length, cl = dir.filter(function (b) { return b.claimed; }).length;
    var v = st.vis;
    function tile(href, icon, label, val, sub) { return '<a class="cc-tile" href="' + href + '"><small><i>' + icon + "</i>" + label + "</small><b>" + val + "</b><em>" + sub + "</em></a>"; }
    return '<div class="cc-tiles">' +
      tile("#listings", ic.list, "Directory listings", biz.toLocaleString(), prem + " Premium · " + pc + " on the postcard · " + cl + " claimed" + (places ? " · plus " + places + " public places" : "")) +
      tile("#system", ic.eye, "Visitors today", v ? (v.today || 0).toLocaleString() : "—", v ? (v.month || 0).toLocaleString() + " visits this month" : "Loading…") +
      "</div>";
  }

  // ---- 3. The team ----
  function personCard(m) {
    var its = itemsFor(m.id), late = its.filter(function (i) { return i.due && days(i.due) < 0; }).length, asks = approvalsFrom(m.id).length;
    var boss = m.dotted ? member(m.dotted) : null;
    return '<button type="button" class="cc-person" data-person="' + esc(m.id) + '">' + avatar(m, 40) +
      "<b>" + esc(m.name) + "</b><span class=\"cc-title\">" + esc(m.title) + "</span>" + pill(m.status) +
      (m.now ? "<p>" + esc(m.now) + "</p>" : "") +
      '<span class="cc-meta">' + (its.length ? its.length + " open" : "Nothing open") + (late ? ' · <em class="cc-late">' + late + " late</em>" : "") + (asks ? ' · <em class="cc-ask">' + asks + " for you</em>" : "") + "</span>" +
      (boss ? '<span class="cc-dot">Targets from ' + esc(boss.name) + "</span>" : "") + "</button>";
  }
  function tree(id) {
    var kids = ((st.team && st.team.members) || []).filter(function (m) { return m.reports_to === id && !m.board; });
    if (!kids.length) return "";
    var leaves = kids.every(function (k) { return !((st.team.members || []).some(function (x) { return x.reports_to === k.id; })); });
    if (leaves && kids.length > 2) {
      // A bigger team of specialists stacks in one pod under its boss, so the chart stays three columns wide.
      return '<ul><li><div class="cc-pod"><small>' + esc(who(id).split(" ")[0]) + "'s team</small>" + kids.map(function (k) {
        var n = itemsFor(k.id).length;
        return '<button type="button" class="cc-mini" data-person="' + esc(k.id) + '">' + avatar(k, 28) + "<span><b>" + esc(k.name) + "</b><small>" + esc(k.title) + "</small></span>" + pill(k.status) + (n ? '<em>' + n + "</em>" : "") + "</button>";
      }).join("") + "</div></li></ul>";
    }
    return "<ul>" + kids.map(function (k) { return "<li>" + personCard(k) + tree(k.id) + "</li>"; }).join("") + "</ul>";
  }
  function team() {
    var T = st.team; if (!T) return "";
    var top = member("todd"), board = T.members.filter(function (m) { return m.board; });
    return '<section><div class="cc-sec-h"><h2><span class="cc-orbit" aria-hidden="true"></span>The team</h2><p>Who reports to whom and what each person is on. Click anyone for their full list.</p></div>' +
      '<div class="cc-org-wrap"><div class="cc-org"><ul><li>' + (top ? personCard(top) : "") + tree("todd") + "</li></ul></div>" +
      (board.length ? '<aside class="cc-board"><h4>Board of Advisors</h4><p>Advises you once a month. Outside the chain, runs nothing.</p>' + board.map(function (m) {
        return '<button type="button" class="cc-seat" data-person="' + esc(m.id) + '">' + avatar(m, 30) + "<span><b>" + esc(m.name) + "</b><small>" + esc(m.title) + "</small></span></button>";
      }).join("") + "</aside>" : "") + "</div></section>";
  }

  // ---- 4. Who's doing what ----
  function work() {
    var T = st.team; if (!T) return "";
    var people = T.members.filter(function (m) { return !m.board && itemsFor(m.id).length; });
    var items = (T.items || []).filter(function (i) { return st.filter === "all" || i.owners.indexOf(st.filter) > -1; })
      .sort(function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : 1; });
    return '<section><div class="cc-sec-h"><h2><span class="cc-orbit" aria-hidden="true"></span>Who\'s doing what</h2><p>Every open item on ' + esc(who("cos")) + "'s list, soonest first.</p></div>" +
      '<div class="cc-card"><div class="cc-chips"><button type="button" data-filter="all" class="' + (st.filter === "all" ? "on" : "") + '">Everyone <i>' + (T.items || []).length + "</i></button>" +
      people.map(function (m) { return '<button type="button" data-filter="' + esc(m.id) + '" class="' + (st.filter === m.id ? "on" : "") + '">' + esc(m.name) + " <i>" + itemsFor(m.id).length + "</i></button>"; }).join("") + "</div>" +
      '<div class="cc-table" role="table"><div class="cc-tr cc-th" role="row"><span>What</span><span>Who</span><span>Waiting on</span><span>Due</span></div>' +
      items.map(function (i) {
        return '<div class="cc-tr" role="row"><span><b>' + esc(i.item) + "</b>" + (i.notes ? "<small>" + esc(i.notes) + "</small>" : "") + '</span><span class="cc-who">' + i.owners.map(function (o) { var m = member(o); return m ? avatar(m, 22) + esc(m.name) : esc(o); }).join("<br>") +
          "</span><span>" + esc(i.waiting === "—" ? "" : i.waiting) + "</span><span>" + when(i.due) + "</span></div>";
      }).join("") + "</div></div></section>";
  }

  // ---- Staff activity log (2026-12-07): what each person said after each automatic run ----
  function activityLog() {
    var runs = (st.team && st.team.activity) || [];
    var rows = runs.length ? runs.map(function (r) {
      var m = ((st.team && st.team.members) || []).filter(function (x) { return x.name === r.who || (x.name || "").split(" ")[0] === r.who; })[0] || { id: "", name: r.who };
      var at = new Date(r.at.replace(" ", "T")).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      return '<div class="cc-log-run"><div class="cc-log-h">' + avatar(m, 26) + "<b>" + esc(r.who) + "</b> <small>" + esc(at) + (r.what ? " · " + esc(r.what) : "") + "</small></div>" +
        '<div class="cc-log-text">' + esc(String(r.text).replace(/\*\*|`/g, "")) + "</div></div>";
    }).join("") : '<div class="cc-empty">No automatic runs logged yet.</div>';
    return '<section id="cc-activity"><details class="cc-card cc-log"' + (st.logOpen ? " open" : "") + "><summary><h3>Staff activity log</h3><span>What " + esc(who("cos")) + " and the team did on their own, newest first (" + runs.length + " runs). Updates after every run.</span></summary>" + rows + "</details></section>";
  }

  function stamp() {
    if (!st.published) return "";
    var hrs = (Date.now() - new Date(st.published)) / 36e5;
    var t = new Date(st.published).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    return '<p class="cc-stamp' + (hrs > 30 ? " old" : "") + '">Team status from ' + esc(who("cos")) + ", " + t + (hrs > 30 ? ". That's over a day old: ask " + esc(who("cos")) + " for a brief (say \"good morning\" or \"brief me\")." : ".") + "</p>";
  }

  function draw() {
    if (st.err && !st.team) { box.innerHTML = tbox.innerHTML = '<div class="cc-card"><h3>Command center</h3><p>Couldn\'t load the team status (' + esc(st.err) + "). The rest of HQ still works.</p></div>"; return; }
    var open = document.activeElement && inside(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) ? document.activeElement : null;
    if (open) return; // don't wipe a note Todd is typing; the next draw catches up
    box.innerHTML = statsStrip() + '<section><div class="cc-sec-h"><h2><span class="cc-orbit" aria-hidden="true"></span>Where the business stands</h2><p>The goal, this month, and the cards being sold right now. <a href="#team">Team &rarr;</a></p></div><div class="cc-stand">' + goalCard() + cardsInFlight() + accountsCard() + "</div></section>";
    tbox.innerHTML = (window.HQ_SITE ? '<p class="cc-allareas">All areas. This page is the same whichever area you pick.</p>' : "") + needsYou() + team() + work() + activityLog() + stamp();
  }

  // ---- Clicks ----
  on("toggle", function (e) {
    if (e.target.classList && e.target.classList.contains("cc-log")) st.logOpen = e.target.open;
    if (e.target.classList && e.target.classList.contains("cc-draft")) st.draftOpen = e.target.open ? e.target.dataset.draft : (st.draftOpen === e.target.dataset.draft ? null : st.draftOpen);
  }, true);
  on("click", function (e) {
    if (e.target.closest("[data-open-log]")) {
      e.preventDefault(); st.logOpen = true; draw();
      var sec = document.getElementById("cc-activity"); if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var btn = e.target.closest("[data-decide]");
    if (btn) {
      var row = btn.closest("[data-app]"), id = row.dataset.app, a = st.team.approvals.filter(function (x) { return x.id === id; })[0];
      var note = row.querySelector("input").value.trim();
      if (btn.dataset.decide === "comment" && !note) { HQ.toast("Type what should change first."); row.querySelector("input").focus(); return; }
      [].forEach.call(row.querySelectorAll("button"), function (b) { b.disabled = true; });
      HQ.post(HQ.TRACKER, "/admin/team", { op: "decide", id: id, title: a ? a.what.slice(0, 200) : "", decision: btn.dataset.decide, note: note }).then(function (r) {
        st.decisions.unshift({ id: r.id, item: id, decision: btn.dataset.decide, note: note, decided_at: r.decided_at, acked: 0 });
        row.querySelector("input").blur(); draw();
        HQ.toast(btn.dataset.decide === "comment" ? "Sent your changes. " + who(a ? a.from : "cos") + " revises the draft and brings it back for your OK." : btn.dataset.decide === "approved" ? (a && a.draft ? "Approved. " + who(a.from) + " sends exactly this draft." : "Approved. " + who("cos") + " picks it up within 5 minutes.") : "Got it: not now. " + who("cos") + " lets them know within 5 minutes.");
      }).catch(function (err) { HQ.toast("Couldn't save: " + err.message); [].forEach.call(row.querySelectorAll("button"), function (b) { b.disabled = false; }); });
      return;
    }
    var tli = e.target.closest("[data-todo]");
    var unat = e.target.closest("[data-todo-unattach]");
    if (tli && unat) { e.preventDefault(); (st.attach[tli.dataset.todo] || []).splice(+unat.dataset.todoUnattach, 1); addFiles(tli.dataset.todo, []); return; }
    if (tli && e.target.closest("[data-todo-done],[data-todo-note],[data-todo-send],[data-todo-undo]")) {
      e.preventDefault();
      var tid = tli.dataset.todo, title = (tli.querySelector(":scope > div > b") || {}).textContent || "General note";
      if (e.target.closest("[data-todo-note]")) { st.noteOpen = tid; draw(); var inp = q('[data-todo="' + tid + '"] input'); if (inp) inp.focus(); return; }
      var un = e.target.closest("[data-todo-undo]");
      if (un) {
        HQ.post(HQ.TRACKER, "/admin/team", { op: "undo", did: +un.dataset.todoUndo }).then(function () {
          st.decisions = st.decisions.filter(function (x) { return x.id !== +un.dataset.todoUndo; }); draw(); HQ.toast("Taken back.");
        }).catch(function (err) { HQ.toast(err.message); });
        return;
      }
      var isDone = !!e.target.closest("[data-todo-done]"), input = tli.querySelector(".cc-todo-form input[type=text]"), note = input ? input.value.trim() : "";
      var att = isDone ? [] : (st.attach[tid] || []);
      if (!isDone && !note && !att.length) { if (input) input.focus(); return; }
      var ctl = e.target.closest("button"); if (ctl) { ctl.disabled = true; if (att.length) ctl.textContent = "Uploading…"; }
      readFiles(att).then(function (files) {
        return HQ.post(HQ.TRACKER, "/admin/team", { op: "decide", id: tid, title: title.slice(0, 200), decision: isDone ? "done" : "comment", note: note, files: files });
      }).then(function (r) {
        st.decisions.unshift({ id: r.id, item: tid, title: title, decision: isDone ? "done" : "comment", note: note, decided_at: r.decided_at, acked: 0, files: r.files || [] });
        if (!isDone) delete st.attach[tid];
        if (input) { input.value = ""; input.blur(); }
        st.noteOpen = null; draw();
        HQ.toast(isDone ? "Marked done. " + who("cos") + " takes it off your list within 5 minutes." : "Sent. " + who("cos") + " picks it up within 5 minutes and hands it to the right person.");
      }).catch(function (err) { HQ.toast("Couldn't save: " + err.message); if (ctl) { ctl.disabled = false; if (att.length) ctl.textContent = "Send"; } });
      return;
    }
    var undo = e.target.closest("[data-undo]");
    if (undo) {
      e.preventDefault();
      // A new answer supersedes the old one; "Change" just puts the question back on screen until Todd answers again.
      var uid = undo.dataset.undo;
      st.decisions = st.decisions.filter(function (x) { return x.item !== uid; }); draw();
      return;
    }
    var call = e.target.closest("[data-call]");
    if (call && e.target.closest("[data-call-open],[data-call-cancel],[data-call-change],[data-fu],[data-call-save]")) {
      e.preventDefault();
      var ck = call.dataset.call, c = ((st.team && st.team.calls && st.team.calls.calls) || []).filter(function (x) { return x.who === ck; })[0], dr = st.callDraft[ck];
      if (e.target.closest("[data-call-open]")) { st.callOpen = st.callOpen === ck ? null : ck; if (document.activeElement) document.activeElement.blur(); draw(); return; }
      if (e.target.closest("[data-call-cancel]")) { st.callOpen = null; delete st.callDraft[ck]; if (document.activeElement) document.activeElement.blur(); draw(); return; }
      if (e.target.closest("[data-call-change]")) { dr = st.callDraft[ck] = dr || {}; dr.lead = "none"; dr.filled = false; dr.next = dr.fu = null; draw(); return; }
      var fu = e.target.closest("[data-fu]");
      if (fu) { dr.fu = fu.dataset.fu === "" ? "" : addDays(+fu.dataset.fu); var di = call.querySelector('[data-cf="fu"]'); if (di) di.value = dr.fu; return; }
      var lead = leadFor(c);
      if (!lead) { HQ.toast("Pick which lead this call was with first."); var li = call.querySelector('[data-cf="leadName"]'); if (li) li.focus(); return; }
      var sv = e.target.closest("[data-call-save]"); sv.disabled = true;
      leadsApi("logActivity", lead.id, lead.Business, { type: "Call", outcome: dr.outcome, note: (dr.note || "").trim(), status: dr.status || "", nextStep: (dr.next || "").trim(), followUp: dr.fu || "" }).then(function (res) {
        var fresh = leadObj(st.leadH, res); st.leads = st.leads.map(function (l) { return String(l.id) === String(fresh.id) ? fresh : l; });
        st.callSaved[ck] = { business: lead.Business, outcome: dr.outcome, fu: dr.fu };
        st.callOpen = null; delete st.callDraft[ck]; if (document.activeElement) document.activeElement.blur(); draw();
        HQ.toast("Saved to " + lead.Business + "'s lead.");
      }).catch(function (err) { sv.disabled = false; HQ.toast("Couldn't save: " + err.message); });
      return;
    }
    var f = e.target.closest("[data-filter]");
    if (f) { st.filter = f.dataset.filter; draw(); return; }
    var p = e.target.closest("[data-person]");
    if (p) openPerson(p.dataset.person);
  });
  on("change", function (e) {
    if (!e.target.matches("[data-todo-file]")) return;
    var li = e.target.closest("[data-todo]"); addFiles(li.dataset.todo, e.target.files); e.target.value = "";
  });
  on("paste", function (e) {
    if (!e.target.matches(".cc-todo-form input[type=text]") || !e.clipboardData || !e.clipboardData.files.length) return;
    e.preventDefault(); addFiles(e.target.closest("[data-todo]").dataset.todo, e.clipboardData.files);
  });
  on("keydown", function (e) { if (e.key === "Enter" && e.target.matches(".cc-todo-form input")) { e.preventDefault(); e.target.closest("[data-todo]").querySelector("[data-todo-send]").click(); return; } if (e.key === "Escape" && e.target.matches(".cc-todo-form input") && st.noteOpen) { st.noteOpen = null; e.target.blur(); draw(); } });
  on("keydown", function (e) { if (e.key === "Enter" && e.target.matches(".cc-app input")) { e.preventDefault(); var b = e.target.closest("[data-app]").querySelector('[data-decide="approved"]'); if (b) b.focus(); } });
  // Keep what Todd types in a call form, so a redraw never loses it.
  function callField(e) {
    var el = e.target.closest("[data-cf]"), form = el && el.closest("[data-call-form]"); if (!form) return;
    var dr = st.callDraft[form.dataset.callForm] = st.callDraft[form.dataset.callForm] || {};
    dr[el.dataset.cf] = el.value;
    if (el.dataset.cf === "leadName") { var m = (st.leads || []).filter(function (l) { return l.Business === el.value; })[0]; if (m) { dr.lead = m.id; el.blur(); draw(); } }
  }
  on("input", callField); on("change", callField);
  on("focusout", function () { setTimeout(function () { if (!inside(document.activeElement)) draw(); }, 50); });

  function openPerson(id) {
    var m = member(id); if (!m) return;
    var boss = m.reports_to ? member(m.reports_to) : null, dotted = m.dotted ? member(m.dotted) : null;
    var team = st.team.members.filter(function (x) { return x.reports_to === id && !x.board; });
    var its = itemsFor(id).sort(function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : 1; });
    var asks = (st.team.approvals || []).filter(function (a) { return a.from === id; });
    var done = (st.team.done || []).filter(function (x) { return x.owners.indexOf(id) > -1; }).slice(0, 6);
    var body = '<div class="cc-dr-who">' + avatar(m, 52) + "<div>" + pill(m.status) + "<p>" + esc(m.lane || "") + "</p></div></div>" +
      '<div class="cc-dr-line"><small>Reports to</small><b>' + (boss ? esc(boss.name) + " · " + esc(boss.title) : m.board ? "Advises Todd" : "—") + "</b>" + (dotted ? "<small>Gets targets from " + esc(dotted.name) + "</small>" : "") + "</div>" +
      (team.length ? '<div class="cc-dr-line"><small>Team</small><b>' + team.map(function (x) { return esc(x.name) + " (" + esc(x.title) + ")"; }).join(", ") + "</b></div>" : "") +
      '<div class="cc-dr-line"><small>Working on now</small><b>' + esc(m.now || "—") + "</b></div>" +
      (m.next ? '<div class="cc-dr-line"><small>Next</small><b>' + esc(m.next) + "</b></div>" : "") +
      (asks.length ? '<div class="cc-dr-line"><small>Asked you for</small>' + asks.map(function (a) { var x = answer(a.id); return "<b>" + esc(a.what) + (x ? ' <span class="cc-pill ' + (x.decision === "approved" ? "ok" : "wait") + '">' + (x.decision === "approved" ? "Approved" : "Not now") + "</span>" : ' <span class="cc-pill bad">Waiting on you</span>') + "</b>"; }).join("") + "</div>" : "") +
      '<div class="cc-dr-line"><small>Open items (' + its.length + ")</small>" + (its.length ? '<ul class="cc-dr-list">' + its.map(function (i) { return "<li><b>" + esc(i.item) + "</b><em>" + when(i.due) + (i.waiting && i.waiting !== "—" ? " · waiting on " + esc(i.waiting) : "") + "</em></li>"; }).join("") + "</ul>" : "<b>Nothing open.</b>") + "</div>" +
      (done.length ? '<div class="cc-dr-line"><small>Recently done</small><ul class="cc-dr-list">' + done.map(function (x) { return "<li><b>" + esc(x.item) + "</b><em>" + short(x.done) + "</em></li>"; }).join("") + "</ul></div>" : "") +
      (m.skill ? '<p class="cc-fine">To talk to ' + esc(m.name.split(" ")[0]) + ", type <code>" + esc(m.skill.charAt(0) === "/" ? m.skill : "/cmo") + "</code> in Claude." + (m.updated ? " Last update " + short(m.updated) + "." : "") + "</p>" : "");
    HQ.drawer({ eyebrow: m.board ? "Board of Advisors" : "The team", title: m.name, sub: esc(m.title), body: body });
  }

  draw();
})();
