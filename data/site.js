/* THIS SITE'S SETTINGS (added 2026-12-09, Phase 3 of the second-area plan).
   One file says which More Views Pro area this website is. Pages, scripts and the build tools read it, so a new
   area's site is a copy of this site with its own data/ folder and this file changed.
   - Browser: loaded before assets/app.js, as window.SITE.
   - Build tools: require("../data/site.js") (tools/lib.js does this).
   After changing name, company, tagline or otherAreas, run `node tools/build-brand.js` to restamp the header,
   footer and schema on every page (the site build also runs it). */
(function (root) {
  var SITE = {
    id: "cv",                                   // the area id used by both Workers (AREAS in worker.js) and HQ
    name: "Coachella Valley Spotlight",         // full product name
    place: "Coachella Valley",                  // first line of the logo, and "the ___" in copy
    product: "Spotlight",                       // second line of the logo
    region: "the valley",                       // how the copy refers to the area
    areaServed: "Coachella Valley, California",
    domain: "coachellavalleyspotlight.com",
    url: "https://coachellavalleyspotlight.com",
    footerNote: "Made in the desert.",           // last words of the footer line
    phone: "(760) 422-5475",
    phoneE164: "+1-760-422-5475",
    postcard: true,                             // false = no card yet: owner lookup and pages offer the waitlist
    premium: true,                              // false = the $49/mo Premium upgrade isn't offered on this site
    visit: "cvs-site",                          // the tracker's daily-visitors counter for this site
    utm: "coachellavalleyspotlight",            // utm_source on links out to businesses
    tracker: "https://cvs-tracker.toddstpierre.workers.dev",
    reservations: "https://local-spotlight-reservations.toddstpierre.workers.dev",
    gaId: "G-6640JVDZJ1",
    firebaseProject: "coachellavalleyspotlight",  // one login for every area (Firebase project is shared)
    social: {
      facebook: "https://www.facebook.com/groups/coachellavalleyspotlight",
      instagram: "https://www.instagram.com/coachellavalleyspotlight/",
      tiktok: "https://www.tiktok.com/@coachellavalleyspotlight",
      youtube: "https://www.youtube.com/@CoachellaValleySpotlight"
    },
    // The company every area belongs to ("Coachella Valley Spotlight by More Views Pro").
    company: "More Views Pro",
    companyLegal: "MoreViews Pro LLC",
    companyUrl: "https://moreviews.pro",
    // The other areas, for "Also from More Views Pro" in the footer. Shown only once live is true.
    otherAreas: [
      { id: "pass", name: "Pass Area Spotlight", url: "https://passareaspotlight.com", live: false }
    ]
  };
  if (typeof module !== "undefined" && module.exports) module.exports = SITE;
  else root.SITE = SITE;
})(typeof window !== "undefined" ? window : this);
