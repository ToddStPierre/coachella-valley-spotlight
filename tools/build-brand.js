#!/usr/bin/env node
/* Stamps this site's brand (data/site.js) onto every page. Added 2026-12-09 (Phase 3 of the second-area plan).
   Safe to run any number of times. Runs last in the site build (.github/workflows/pages.yml), so generated pages get
   it too; run it by hand after changing data/site.js and commit the hand-made pages it changes.
   What it writes, on every .html page:
   1. The logo text: place / product, plus the "by More Views Pro" line (every <a class="brand">, header and footer).
   2. The footer's bottom line: "<name> is a More Views Pro product", and "Also from More Views Pro: ..." once
      another area is live.
   3. Schema: the site's Organization and WebSite (name, address, phone, socials) from data/site.js, with
      parentOrganization = More Views Pro.
   4. <script src="data/site.js"> before assets/app.js, so scripts can read window.SITE.
   5. assets/style.css?v=<content hash>, so a style change always reaches returning visitors.
   7. An area's own theme stylesheet (and its fonts) after style.css, when site.js names one.
   6. The Google Analytics id (site.js gaId); with none, analytics is off.
   Usage: node tools/build-brand.js [--check]   (--check: report pages that would change, write nothing) */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const SITE = require(path.join(root, "data", "site.js"));
const CHECK = process.argv.includes("--check");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const cssHash = crypto.createHash("sha1").update(fs.readFileSync(path.join(root, "assets", "style.css"))).digest("hex").slice(0, 8);
const themeHash = SITE.theme && fs.existsSync(path.join(root, SITE.theme)) ? crypto.createHash("sha1").update(fs.readFileSync(path.join(root, SITE.theme))).digest("hex").slice(0, 8) : "";
const year = new Date().getFullYear();
const lockup = `<span>${esc(SITE.place)}<small>${esc(SITE.product)}</small><em class="brand-by">by ${esc(SITE.company)}</em></span></a>`;
const also = (SITE.otherAreas || []).filter(a => a.live);
const baseLine = `<span>&copy; ${year} ${esc(SITE.companyLegal)}. ${esc(SITE.name)} is a <a href="${esc(SITE.companyUrl)}/">${esc(SITE.company)}</a> product.` +
  (also.length ? ` Also from ${esc(SITE.company)}: ${also.map(a => `<a href="${esc(a.url)}/">${esc(a.name)}</a>`).join(", ")}.` : "") + (SITE.footerNote ? " " + esc(SITE.footerNote) : "") + `</span>`;
const parent = { "@type": "Organization", name: SITE.company, legalName: SITE.companyLegal, url: SITE.companyUrl + "/" };
const orgId = SITE.url + "/#org";

function stamp(html) {
  let s = html;
  // 1. Logo text (the svg mark before it is left alone).
  s = s.replace(/(<a class="brand" href="[^"]*">[\s\S]*?<\/svg>)<span>[\s\S]*?<\/span><\/a>/g, (m, a) => a + lockup);
  // 2. Footer bottom line (the first span; the legal links span after it is left alone).
  s = s.replace(/<div class="footer-base"><span>[\s\S]*?<\/span>/g, '<div class="footer-base">' + baseLine);
  // 3. parentOrganization on this site's Organization.
  s = s.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (m, body) => {
    if (!/\/#(org|website)"/.test(body)) return m;
    let o; try { o = JSON.parse(body); } catch (e) { return m; }
    let hit = false;
    (o["@graph"] || [o]).forEach(n => {
      if (!n || typeof n["@id"] !== "string") return;
      if (n["@type"] === "Organization" && /\/#org$/.test(n["@id"])) {
        Object.assign(n, { "@id": orgId, name: SITE.name, url: SITE.url + "/", telephone: SITE.phoneE164 });
        if (SITE.social) n.sameAs = Object.values(SITE.social);
        if (n.areaServed && SITE.areaServed) n.areaServed.name = SITE.areaServed;
        n.parentOrganization = parent; hit = true;
      } else if (n["@type"] === "WebSite" && /\/#website$/.test(n["@id"])) {
        Object.assign(n, { "@id": SITE.url + "/#website", name: SITE.name, url: SITE.url + "/", publisher: { "@id": orgId } }); hit = true;
      }
    });
    return hit ? '<script type="application/ld+json">' + JSON.stringify(o).replace(/</g, "\\u003c") + "</script>" : m;
  });
  // 4. data/site.js before app.js (same path prefix app.js uses).
  if (s.indexOf("data/site.js") < 0) s = s.replace(/<script src="([^"]*)assets\/app\.js/, (m, pre) => `<script src="${pre}data/site.js"></script>` + m);
  // 6. Google Analytics id from site.js (no id = analytics stays off; the gtag() stub still exists for the scripts).
  s = s.replace(/gtag\('config', '[^']*'\)/g, `gtag('config', '${SITE.gaId || ""}')`)
       .replace(/googletagmanager\.com\/gtag\/js\?id=[A-Za-z0-9-]*/g, "googletagmanager.com/gtag/js?id=" + (SITE.gaId || ""))
       .replace(/\bvar off = (?:false|true);/, "var off = " + (SITE.gaId ? "false" : "true") + ";");
  // 5. Stylesheet version from its content.
  s = s.replace(/assets\/style\.css\?v=[A-Za-z0-9]+/g, "assets/style.css?v=" + cssHash);
  // 7. Area theme (site.js theme: "assets/theme-pass.css", themeFonts: Google Fonts css2 URL): its own look on top of style.css.
  s = s.replace(/\n?<link rel="stylesheet" href="[^"]*" data-theme>/g, "");
  if (SITE.theme) s = s.replace(/(<link rel="stylesheet" href="([^"]*)assets\/style\.css\?v=[A-Za-z0-9]+">)/, (m, link, pre) =>
    link + (SITE.themeFonts ? `\n<link rel="stylesheet" href="${SITE.themeFonts}" data-theme>` : "") + `\n<link rel="stylesheet" href="${pre}${SITE.theme}?v=${themeHash}" data-theme>`);
  return s;
}

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".") || e.name === "node_modules" || e.name === "tools") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith(".html")) out.push(p);
  }
  return out;
}

let changed = 0;
const files = walk(root, []);
for (const f of files) {
  const before = fs.readFileSync(f, "utf8"), after = stamp(before);
  if (after === before) continue;
  changed++;
  if (CHECK) console.log("would change: " + path.relative(root, f)); else fs.writeFileSync(f, after);
}
console.log(`build-brand: ${SITE.name} by ${SITE.company}; ${files.length} pages, ${changed} ${CHECK ? "would change" : "changed"} (style.css v=${cssHash})`);
