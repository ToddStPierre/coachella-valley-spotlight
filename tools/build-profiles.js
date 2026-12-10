/* Builds a profile page for every real (non-sample) business in data/directory.js
   at business/<slug>/index.html, using index.html's header and footer.
   Runs automatically on GitHub when you push. Run it locally with: node tools/build-profiles.js */
const fs = require("fs"), path = require("path");
const { INFO, schemaType, root, SITE, held, loadData, esc, slugOf, ldjson, landingPages, shell, metaTags, breadcrumbs } = require("./lib");
const DATA = loadData(), list = (DATA.directory || []).filter(b => !b.sample), deals = DATA.deals || [];
const { head, headRest, header, footer } = shell();
const landing = landingPages(list);
// Map pins (data/geo.js, from tools/geocode.js): slug -> [lat, lng, address hash]. Used for the profile's geo schema.
const GEO = (() => { const g = path.join(root, "data", "geo.js"), ctx = { window: {} }; if (fs.existsSync(g)) require("vm").runInNewContext(fs.readFileSync(g, "utf8"), ctx); return ctx.window.CVS_GEO || {}; })();
const nice = d => { const [y, m, dd] = d.split("-").map(Number); return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m - 1] + " " + dd + ", " + y; };
const outbound = u => { try { const x = new URL(u); x.searchParams.set("utm_source", INFO.utm); x.searchParams.set("utm_medium", "profile"); return x.toString(); } catch { return u; } };

// vCard 3.0 for "Save to contacts". Escapes per RFC 2426, CRLF line endings, long lines folded at 75 characters.
function vcard(b, slug, tel) {
  const v = s => String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  const fold = l => { const out = []; while (l.length > 75) { out.push(l.slice(0, 75)); l = " " + l.slice(75); } out.push(l); return out.join("\r\n"); };
  // X-ABShowAs:COMPANY makes iPhone file it as a business (by name, with a building icon); Android reads FN/N/ORG.
  const lines = ["BEGIN:VCARD", "VERSION:3.0", "FN:" + v(b.name), "N:" + v(b.name) + ";;;;", "ORG:" + v(b.name), "X-ABShowAs:COMPANY"];
  if (tel) lines.push("TEL;TYPE=WORK,VOICE:" + v(b.phone));
  if (b.address) {
    // "73705 El Paseo, Palm Desert, CA 92260" -> street, city, state, ZIP
    const parts = b.address.split(",").map(x => x.trim()), zip = (b.address.match(/\b(\d{5})(?:-\d{4})?\s*$/) || [])[1] || "";
    const street = parts.length > 2 ? parts.slice(0, parts.length - 2).join(", ") : parts[0];
    lines.push("ADR;TYPE=WORK:;;" + v(street) + ";" + v(b.city || parts[parts.length - 2] || "") + ";CA;" + zip + ";USA");
  }
  if (b.url) lines.push("URL:" + v(b.url));
  lines.push("NOTE:" + v((b.service || b.category ? (b.service || b.category) + ". " : "") + "Saved from " + INFO.name + ": " + SITE + "/business/" + slug + "/"));
  lines.push("END:VCARD");
  return lines.map(fold).join("\r\n") + "\r\n";
}

fs.rmSync(path.join(root, "business"), { recursive: true, force: true });
for (const b of list) {
  const slug = slugOf(b);
  const tel = b.phone ? b.phone.replace(/[^\d+]/g, "") : "";
  const desc = `${b.name}: ${b.service || b.category} in ${b.city}. ${b.blurb || ""}`.slice(0, 300);
  const url = `business/${slug}/`;
  const cityPage = landing.find(p => p.kind === "city" && p.city === b.city);
  const catPage = [b.service, b.category].filter(Boolean).map(t => landing.find(p => p.kind === "combo" && p.city === b.city && p.category === t) || landing.find(p => p.kind === "category" && p.category === t)).find(Boolean);
  const kind = b.service || b.category;
  const trail = [["Home", ""], ["Directory", "directory"]].concat(cityPage ? [[b.city, cityPage.path]] : []).concat([[b.name, url]]);
  const schema = { "@context": "https://schema.org", "@type": schemaType(b), "@id": SITE + "/" + url + "#business", name: b.name, image: b.image ? SITE + "/" + b.image : undefined, description: b.about || b.blurb, telephone: b.phone || undefined, url: b.url || undefined, address: { "@type": "PostalAddress", streetAddress: b.address || undefined, addressLocality: b.city, addressRegion: "CA", addressCountry: "US" }, areaServed: b.area || INFO.place };
  const prem = !!(b.premium || b.featured);
  const today = new Date().toISOString().slice(0, 10);
  // The deal: the owner's own offer (Premium, edited on their dashboard), else a deals.js deal for this business
  // (matched by slug, or by name for entries without one). "Claim this deal" opens the same ticket as the deals page,
  // and a postcard QR scan (s.html -> ?from=qr) opens it automatically.
  const dl = deals.find(d => (d.slug ? d.slug === slug : d.business === b.name) && (!d.expires || d.expires >= today));
  const offer = (prem && b.offer && b.offer.title && (!b.offer.expires || b.offer.expires >= today) ? b.offer : null) ||
    (dl ? { title: dl.offer, details: dl.details, expires: dl.expires } : null);
  const rows = [["Area served", b.area], ["Address", b.address], ["Hours", (prem || b.public) && b.hours], ["Size", b.size], ["Happy hour", b.happyHour]].filter(r => r[1]);
  const gallery = prem ? (b.gallery || []) : [];
  // Related: same service (or category) in the same city first, then valley-wide. Up to 4.
  const sameKind = x => x !== b && (x.service || x.category) === kind;
  const related = list.filter(x => sameKind(x) && x.city === b.city).concat(list.filter(x => sameKind(x) && x.city !== b.city)).slice(0, 4);
  // Map: by address when we have one, otherwise a search for the business name in its city.
  const mapQ = b.address ? (/\bCA\b/.test(b.address) ? b.address : b.address + ", " + b.city + ", CA") : b.city + ", CA";
  const mapPlace = encodeURIComponent((b.public && b.address ? "" : b.name + ", ") + mapQ);
  const ico = p => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const I = {
    pin: ico('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    phone: ico('<path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5L16 14l4 1.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"/>'),
    web: ico('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3Z"/>'),
    area: ico('<path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3Z"/><path d="M9 4v13M15 7v13"/>'),
    clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')
  };
  const SOCIAL = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok", yelp: "Yelp", youtube: "YouTube", x: "X" };
  const social = Object.keys(SOCIAL).filter(k => b.social && b.social[k]);
  const facts = [["Happy hour", b.happyHour], ["Size", b.size], ["Area served", b.area]].filter(r => r[1]);
  // Court details (pickleball and tennis): what a player checks before driving over.
  const C = b.courts || {};
  const courtRows = [["Courts", b.size], ["Setup", C.setup], ["Surface", C.surface], ["Nets", C.nets], ["Lights", C.lights], ["How play works", C.play], ["Skill levels", C.levels], ["Reservations", C.reserve], ["Cost", C.cost], ["Lessons and leagues", C.lessons], ["Closures", C.closures], ["Court rules", C.rules], ["Good to know", C.note], ["Questions", C.contact]].filter(r => r[1]);
  // Trail details (hiking trails): what a hiker checks before heading out.
  const TR = b.trail || {};
  const trailRows = [["Distance", TR.length], ["Climb", TR.climb], ["Difficulty", TR.difficulty], ["Time", TR.time], ["The route", TR.route], ["Dogs", TR.dogs], ["Fee", TR.fee], ["Hours", TR.hours], ["Permit", TR.permit], ["Parking", TR.parking], ["At the trailhead", TR.facilities], ["Shade", TR.shade], ["Best time to go", TR.season], ["Guided hikes", TR.guided], ["Closures", TR.closures], ["Before you go", TR.rules], ["Good to know", TR.note], ["Questions", TR.contact]].filter(r => r[1]);
  const showHours = (prem || b.public) && b.hours;
  const owner = !b.public;
  // More structured data for search engines and AI assistants. Only things the page itself shows:
  // the pin (only when we have a street address), social links, hours (when shown) and the map link.
  const pin = GEO[slug];
  if (pin && b.address) schema.geo = { "@type": "GeoCoordinates", latitude: pin[0], longitude: pin[1] };
  if (social.length) schema.sameAs = social.map(k => b.social[k]);
  if (showHours) schema.openingHours = b.hours;
  schema.hasMap = "https://www.google.com/maps/search/?api=1&query=" + mapPlace;
  const html = `${head}${metaTags({ title: `${b.name} | ${kind} in ${b.city}, CA`, description: desc, url, image: prem && b.image })}${held(b) ? '<meta name="googlebot" content="noindex, follow">\n' : ""}<base href="../../">
${headRest}${ldjson(schema)}${ldjson(breadcrumbs(trail))}
</head>
<body data-profile="${slug}" data-name="${esc(b.name)}" data-city="${esc(b.city || "")}" data-phone="${esc(b.phone || "")}" data-ad="${esc(b.image || "")}" data-paid="${b.premium || b.featured || b.postcard ? 1 : ""}">
${header}
<main id="main" tabindex="-1">
<div data-biz="${slug}" data-noimp>
<section class="page-hero pf-hero"><div class="wrap">
<nav class="crumbs" aria-label="Breadcrumb"><a href="directory">Directory</a>${cityPage ? ` &rsaquo; <a href="${cityPage.path}">${esc(b.city)}</a>` : ""}${catPage ? ` &rsaquo; <a href="${catPage.path}">${esc(catPage.category)}</a>` : ""}</nav>
<span class="eyebrow" style="margin-top:24px"><span class="stripe-mini"></span>${esc(kind)} &middot; ${esc(b.city)}</span>
</div></section>
<section class="pf-body"><div class="wrap pf-grid">
<div class="pf-left">
<div class="pf-head">
<h1>${esc(b.name)}</h1>
${b.claimed && owner ? '<span class="verified verified-lg">&#10003; Verified by owner</span>' : ""}
${b.googlePlaceId ? '<p class="pf-rating" data-rating hidden></p>' : ""}
${b.postcard || prem ? '<span class="pf-badge">' + (b.postcard ? "Sponsor &middot; On the Spotlight postcard" : "Premium listing") + '</span>' : ""}
<p class="pf-lede">${esc(b.blurb)}</p>
<div class="cta-row">
${tel ? `<a class="btn" href="tel:${tel}" data-track="call">Call ${esc(b.phone)}</a>` : ""}
${tel || b.url || b.address ? `<a class="btn btn-ghost" href="business/${slug}/contact.vcf" data-contact data-track="contact" title="Add ${esc(b.name)} to your phone's contacts"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M19 8v6M16 11h6"/></svg> Save to contacts</a>` : ""}
${b.url ? `<a class="btn btn-ghost" href="${esc(outbound(b.url))}" target="_blank" rel="noopener" data-track="website">Visit website &rarr;</a>` : ""}
${b.googlePlaceId ? `<a class="btn btn-ghost" href="https://search.google.com/local/writereview?placeid=${esc(b.googlePlaceId)}" target="_blank" rel="noopener" data-track="review">Leave a Google review</a>` : ""}
<button type="button" class="btn btn-ghost fav-btn" data-fav="biz:${slug}" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.4-9.3C1.4 8.3 3.2 4.8 6.6 4.5c2-.2 3.7.9 5.4 2.9 1.7-2 3.4-3.1 5.4-2.9 3.4.3 5.2 3.8 4 6.7-1.9 4.7-9.4 9.3-9.4 9.3Z"/></svg><span>Save</span></button>
</div>
${owner ? '<p class="pf-mention"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4Z"/><path d="M8 9.5h8M8 12.5h5"/></svg><span>Tell them you found them on <b>' + esc(INFO.name) + '</b>.</span></p>' : ""}
</div>
<div class="pf-main">
${(prem && b.about) ? `<div class="pf-card"><h2>About</h2><p>${esc(b.about)}</p></div>` : ""}
${offer ? `<div class="pf-card" id="deal"><h2>Deals${b.postcard ? ' <span class="pf-deal-tag">On the postcard</span>' : ""}</h2><div class="pf-deal">${b.image ? `<img src="${esc(b.image)}" alt="${esc(offer.title + " from " + b.name)}" loading="lazy">` : ""}<div><b>${esc(offer.title)}</b>${offer.details ? `<p>${esc(offer.details)}</p>` : ""}<p class="pf-deal-meta">${offer.expires ? `Good through ${esc(nice(offer.expires))}` : "Ongoing"} &middot; Show your code or mention ${esc(INFO.name)}</p><div class="pf-deal-btns"><button type="button" class="btn" data-claim-offer data-slug="${esc(slug)}" data-business="${esc(b.name)}" data-city="${esc(b.city || "")}" data-offer="${esc(offer.title)}" data-details="${esc(offer.details || "")}" data-expires="${esc(offer.expires || "")}" data-phone="${esc(b.phone || "")}">Claim this deal</button>${tel ? `<a class="btn btn-ghost" href="tel:${tel}" data-track="call">Call</a>` : ""}</div></div></div></div>` : ""}
<div class="pf-card pf-contact">
<ul>
${b.address ? `<li>${I.pin}<span>${esc(b.address)}</span></li>` : ""}
${!b.address && b.area ? `<li>${I.area}<span>${esc(b.area)}</span></li>` : ""}
${!b.address && !b.area ? `<li>${I.area}<span>${esc(b.city)}, CA</span></li>` : ""}
</ul>
${`<iframe class="pf-map" title="Map of ${esc(b.name)}" src="https://maps.google.com/maps?q=${mapPlace}&amp;z=15&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe><a class="pf-dir" href="https://www.google.com/maps/dir/?api=1&amp;destination=${mapPlace}" target="_blank" rel="noopener">Get directions &rarr;</a>`}
</div>
${b.features && b.features.length ? `<div class="pf-card"><h2>What it has</h2><ul class="feat-pills feat-lg" aria-label="Features">${b.features.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
${b.courts && courtRows.length ? `<div class="pf-card pf-courts"><h2>Court details</h2><dl class="facts">${courtRows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl>${C.checked ? `<p class="pf-checked">Last checked ${esc(nice(C.checked))}. Hours and rules change, so call or check the official page before you go.</p>` : ""}</div>` : ""}
${b.trail && trailRows.length ? `<div class="pf-card pf-courts pf-trail"><h2>Trail details</h2><dl class="facts">${trailRows.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl>${TR.checked ? `<p class="pf-checked">Last checked ${esc(nice(TR.checked))}. Hours, fees and trail rules change, so check the official page before you go. In the desert, start early and carry plenty of water.</p>` : ""}</div>` : ""}
${prem && b.googlePlaceId ? `<section class="g-reviews pf-card" data-reviews="${slug}" hidden></section>` : ""}
${gallery.length ? `<div class="pf-card"><h2>Photos</h2><div class="gallery">${gallery.map((g, i) => `<img src="${esc(g)}" alt="${esc(b.name)} photo ${i + 1}" loading="lazy">`).join("")}</div></div>` : ""}
</div>
</div>
<aside class="pf-side">
${prem && b.image ? `<figure class="profile-ad"><img src="${esc(b.image)}" alt="${esc(b.imageAlt || b.name + " ad")}"><figcaption>As seen on the Spotlight postcard</figcaption></figure>` : ""}
${showHours ? `<div class="pf-card"><h2>${I.clock} Hours</h2><p class="pf-hours">${esc(b.hours)}</p></div>` : ""}
${facts.length ? `<div class="pf-card"><h2>Good to know</h2><dl class="facts">${facts.map(r => `<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join("")}</dl></div>` : ""}
${social.length ? `<div class="pf-card"><h2>Follow</h2><ul class="pf-social">${social.map(k => `<li><a href="${esc(b.social[k])}" target="_blank" rel="noopener">${SOCIAL[k]}</a></li>`).join("")}</ul></div>` : ""}
${owner && !prem ? (INFO.premium === false // a site without Premium (data/site.js) offers the free claim instead
  ? `<div class="pf-card pf-upsell"><h2>Is this your business?</h2><p>Claim your free listing to fix your details, add a description and get the &ldquo;Verified by owner&rdquo; badge.</p><a class="btn" href="claim?b=${esc(slug)}">Claim it free</a></div>`
  : `<div class="pf-card pf-upsell"><h2>Is this your business?</h2><p>Add your hours, photos, a special offer and live Google reviews with a Premium listing, and see how many people view and call you each month.</p><a class="btn" href="advertise#plans">See Premium</a></div>`) : ""}
<div class="pf-card pf-owner">
${owner ? (b.claimed ? '<p><span class="claimed-badge">&#10003; Verified by owner</span></p>' : `<p><a href="claim.html?b=${slug}">Claim this listing &rarr;</a><br><span>Free. Keep your details up to date yourself.</span></p>`) : ""}
<p><a href="contact?topic=${encodeURIComponent("Fix or update a listing")}&about=${encodeURIComponent(b.name)}&city=${encodeURIComponent(b.city)}&page=${encodeURIComponent(url)}#form">Suggest an edit &rarr;</a><br><span>See something wrong or out of date?</span></p>
</div>
</aside>
</div></section>
${related.length ? `<section class="pf-related"><div class="wrap"><h2 class="month-head"><span class="stripe-mini"></span>More ${esc(/^(Italian|Mexican|Asian|Latin|Mediterranean|American|Vegan)\b/.test(kind) ? kind : kind.charAt(0).toLowerCase() + kind.slice(1))} nearby</h2><div class="grid">${related.map(x => `<a class="card pf-rel" href="business/${slugOf(x)}/"><span class="meta">${esc(x.service || x.category)} &middot; ${esc(x.city)}</span><b>${esc(x.name)}</b><span>${esc(x.blurb)}</span></a>`).join("")}</div></div></section>` : ""}
</div>
<div class="wrap"><div class="biz-band"><p><strong>Own a local business?</strong><br>List it free, or go Premium for photos, hours, offers and monthly stats.</p><a class="btn" href="advertise#plans">See listing plans</a></div></div>
</main>
${footer}
<script src="assets/app.js?v=20261209area"></script>
</body>
</html>
`;
  fs.mkdirSync(path.join(root, "business", slug), { recursive: true });
  fs.writeFileSync(path.join(root, "business", slug, "index.html"), html);
  // Save to contacts (2026-12-10): a vCard 3.0 file beside the page. iPhone Safari opens it as a contact card with
  // "Create New Contact"; Android opens it in the Contacts app. Made from the listing on every build, so it's always current.
  if (tel || b.url || b.address) fs.writeFileSync(path.join(root, "business", slug, "contact.vcf"), vcard(b, slug, tel));
  console.log("built business/" + slug + "/");
}
