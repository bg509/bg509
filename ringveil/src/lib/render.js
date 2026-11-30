// Renders a complete one-page business site from lead facts + copy.
// Output is a single self-contained index.html (plus downloaded images).
import { config, previewUrl } from "./config.js";

const PALETTE = {
  "navy-gold":       { primary: "#1d2d50", accent: "#e0a526", soft: "#f4f1ea", ink: "#141a26" },
  "forest":          { primary: "#1f4d3a", accent: "#d9a441", soft: "#eef3ee", ink: "#14221b" },
  "charcoal-orange": { primary: "#24272b", accent: "#f26b1d", soft: "#f3f2f0", ink: "#17191c" },
  "teal":            { primary: "#0f5257", accent: "#f2b134", soft: "#eaf4f3", ink: "#0d2326" },
  "plum":            { primary: "#4a2545", accent: "#e8a598", soft: "#f6eef3", ink: "#22121f" },
  "brick":           { primary: "#8c2f22", accent: "#f2a65a", soft: "#f7f0ec", ink: "#22140f" },
  "slate-blue":      { primary: "#2f4858", accent: "#f6ae2d", soft: "#eef2f5", ink: "#16232b" },
  "espresso":        { primary: "#3b2a20", accent: "#c8553d", soft: "#f6efe7", ink: "#1e1510" },
};

export const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const tel = (p = "") => "tel:" + p.replace(/[^\d+]/g, "");

function stars(n) {
  const full = Math.round(n || 0);
  return "★★★★★".slice(0, full) + "☆☆☆☆☆".slice(0, 5 - full);
}

export function renderSite(lead, copy, assets = {}) {
  const c = PALETTE[copy.palette] || PALETTE["navy-gold"];
  const where = [lead.city, lead.state].filter(Boolean).join(", ");
  const mapQ = encodeURIComponent(lead.address || `${lead.name} ${where}`);
  const hero = assets.hero ? `url('${esc(assets.hero)}')` : `linear-gradient(135deg, ${c.primary}, ${c.ink})`;
  const gallery = (assets.gallery || []).slice(0, 6);
  const reviews = (lead.reviews || []).filter((r) => r.text.length > 40).slice(0, 3);
  const url = previewUrl(lead.slug);

  const jsonLd = {
    "@context": "https://schema.org", "@type": "LocalBusiness", name: lead.name,
    telephone: lead.phone || undefined, address: lead.address || undefined,
    aggregateRating: lead.rating ? { "@type": "AggregateRating", ratingValue: lead.rating, reviewCount: lead.reviewCount } : undefined,
    openingHours: lead.hours?.length ? lead.hours : undefined,
  };

  const claimHref = `${config.baseUrl}/claim/?site=${encodeURIComponent(lead.slug)}`;
  const optoutHref = `${config.baseUrl}/optout/?site=${encodeURIComponent(lead.slug)}`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(copy.seoTitle)}</title>
<meta name="description" content="${esc(copy.metaDescription)}">
<meta property="og:title" content="${esc(lead.name)} — website concept">
<meta property="og:description" content="A free redesign concept for ${esc(lead.name)}, prepared by ${esc(config.studio)}.">
${assets.hero ? `<meta property="og:image" content="${esc(url + assets.hero)}">` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
<style>
:root{--p:${c.primary};--a:${c.accent};--soft:${c.soft};--ink:${c.ink};--muted:#5b6270;--r:14px}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font:16px/1.6 Inter,system-ui,sans-serif;color:var(--ink);background:#fff;padding-top:44px}
h1,h2,h3{font-family:Fraunces,Georgia,serif;line-height:1.15;letter-spacing:-.01em}
a{color:inherit}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px}
.rv-ribbon{position:fixed;inset:0 0 auto 0;height:44px;z-index:50;background:#0b0d12;color:#e9ecf2;font-size:13px;display:flex;align-items:center;justify-content:center;gap:12px;padding:0 12px;text-align:center}
.rv-ribbon b{color:#fff}.rv-ribbon a{background:var(--a);color:#111;text-decoration:none;font-weight:600;padding:5px 12px;border-radius:999px;white-space:nowrap}
.rv-ribbon .rv-x{background:none;color:#9aa3b2;padding:0;font-weight:400;text-decoration:underline}
header.nav{position:sticky;top:44px;z-index:40;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid #eceef2}
header.nav .wrap{display:flex;align-items:center;justify-content:space-between;height:68px;gap:16px}
.brand{display:flex;align-items:center;gap:10px;font-family:Fraunces,serif;font-weight:700;font-size:20px;text-decoration:none}
.brand img{height:40px;width:auto}
.nav-links{display:flex;gap:22px;font-weight:500;font-size:15px}.nav-links a{text-decoration:none;color:var(--muted)}.nav-links a:hover{color:var(--p)}
.btn{display:inline-flex;align-items:center;gap:8px;background:var(--a);color:#111;font-weight:600;text-decoration:none;padding:12px 20px;border-radius:999px;transition:transform .15s}
.btn:hover{transform:translateY(-1px)}.btn.ghost{background:transparent;border:1.5px solid currentColor;color:#fff}
.hero{position:relative;color:#fff;background:${hero} center/cover;min-height:560px;display:flex;align-items:center}
.hero:before{content:"";position:absolute;inset:0;background:linear-gradient(100deg,rgba(0,0,0,.72),rgba(0,0,0,.25))}
.hero .wrap{position:relative;padding:90px 20px}
.hero h1{font-size:clamp(36px,6vw,64px);max-width:760px}
.hero p{font-size:clamp(17px,2.2vw,21px);max-width:620px;margin:18px 0 30px;opacity:.92}
.hero .ctas{display:flex;gap:12px;flex-wrap:wrap}
.trust{background:var(--p);color:#fff}.trust .wrap{display:flex;flex-wrap:wrap;gap:12px 40px;justify-content:center;padding:18px 20px;font-weight:500}
.trust span{opacity:.95}.trust .st{color:var(--a);letter-spacing:2px}
section{padding:88px 0}section.soft{background:var(--soft)}
.eyebrow{color:var(--p);font-weight:600;text-transform:uppercase;letter-spacing:.12em;font-size:13px;margin-bottom:10px}
h2{font-size:clamp(28px,4vw,42px);margin-bottom:18px}
.grid{display:grid;gap:22px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));margin-top:36px}
.card{background:#fff;border:1px solid #e8eaee;border-radius:var(--r);padding:28px;box-shadow:0 1px 2px rgba(0,0,0,.03)}
.card h3{font-size:21px;margin-bottom:8px}.card p{color:var(--muted)}
.card .ic{width:42px;height:42px;border-radius:12px;background:var(--soft);color:var(--p);display:grid;place-items:center;font-weight:700;margin-bottom:16px}
.about{display:grid;grid-template-columns:1.1fr .9fr;gap:56px;align-items:center}
.about p{color:var(--muted);margin-bottom:14px;font-size:17px}
.about .ph{aspect-ratio:4/3;border-radius:var(--r);background:var(--soft) center/cover;box-shadow:0 20px 40px -20px rgba(0,0,0,.35)}
.why{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:36px}
.why div{border-top:3px solid var(--a);padding-top:18px}.why h3{font-size:20px;margin-bottom:6px}.why p{color:var(--muted)}
.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:32px}
.gallery div{aspect-ratio:1;border-radius:10px;background:#ddd center/cover}
.quote{background:#fff;border-radius:var(--r);padding:28px;border:1px solid #e8eaee}
.quote .st{color:var(--a);letter-spacing:2px}.quote p{margin:12px 0;font-size:16.5px}.quote cite{color:var(--muted);font-style:normal;font-size:14px}
details{border-bottom:1px solid #e3e6eb;padding:18px 0}summary{cursor:pointer;font-weight:600;font-size:17px}details p{color:var(--muted);margin-top:10px}
.contact{display:grid;grid-template-columns:1fr 1fr;gap:40px}
.contact dl{display:grid;grid-template-columns:110px 1fr;gap:12px 16px;margin-top:24px}.contact dt{font-weight:600}.contact dd{color:var(--muted)}
.contact iframe{width:100%;height:100%;min-height:340px;border:0;border-radius:var(--r)}
.hours li{list-style:none}
footer{background:var(--ink);color:#c9ced8;padding:40px 0;font-size:14px}footer .wrap{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
.attrib{font-size:12px;opacity:.7;margin-top:8px}
.callbar{display:none}
@media (max-width:820px){
  .nav-links{display:none}.about,.contact{grid-template-columns:1fr}.why{grid-template-columns:1fr}.gallery{grid-template-columns:repeat(2,1fr)}
  section{padding:64px 0}.hero{min-height:480px}
  .callbar{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:45;background:var(--a);color:#111;justify-content:center;padding:14px;font-weight:700;text-decoration:none}
  body{padding-bottom:52px}.rv-ribbon{font-size:12px}.rv-ribbon .rv-hide{display:none}
}
</style>
</head>
<body>
<div class="rv-ribbon" role="note">
  <span><b>Website concept</b><span class="rv-hide"> for ${esc(lead.name)}</span> · made by ${esc(config.studio)} · not the official site</span>
  <a href="${esc(claimHref)}">Make it yours</a>
  <a class="rv-x rv-hide" href="${esc(optoutHref)}">Take down</a>
</div>

<header class="nav"><div class="wrap">
  <a class="brand" href="#top">${assets.logo ? `<img src="${esc(assets.logo)}" alt="">` : ""}<span>${esc(lead.name)}</span></a>
  <nav class="nav-links"><a href="#services">Services</a><a href="#about">About</a>${reviews.length ? '<a href="#reviews">Reviews</a>' : ""}<a href="#contact">Contact</a></nav>
  ${lead.phone ? `<a class="btn" href="${tel(lead.phone)}">${esc(lead.phone)}</a>` : `<a class="btn" href="#contact">Contact</a>`}
</div></header>

<main id="top">
<section class="hero"><div class="wrap">
  <h1>${esc(copy.heroHeadline)}</h1>
  <p>${esc(copy.heroSubhead)}</p>
  <div class="ctas">
    ${lead.phone ? `<a class="btn" href="${tel(lead.phone)}">${esc(copy.primaryCta)}</a>` : ""}
    <a class="btn ghost" href="#services">See services</a>
  </div>
</div></section>

<div class="trust"><div class="wrap">
  ${lead.rating ? `<span><span class="st">${stars(lead.rating)}</span> ${lead.rating} on Google (${lead.reviewCount} reviews)</span>` : ""}
  ${where ? `<span>Serving ${esc(where)}</span>` : ""}
  ${lead.hours?.length ? `<span>${esc(todayHint(lead.hours))}</span>` : ""}
</div></div>

<section id="services"><div class="wrap">
  <div class="eyebrow">What we do</div>
  <h2>Services</h2>
  <div class="grid">
    ${copy.services.map((s, i) => `<div class="card"><div class="ic">${String(i + 1).padStart(2, "0")}</div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p></div>`).join("\n    ")}
  </div>
</div></section>

<section id="about" class="soft"><div class="wrap about">
  <div>
    <div class="eyebrow">About us</div>
    <h2>${esc(lead.name)}</h2>
    ${copy.aboutParagraphs.map((p) => `<p>${esc(p)}</p>`).join("\n    ")}
  </div>
  <div class="ph" style="${gallery[0] ? `background-image:url('${esc(gallery[0])}')` : `background:linear-gradient(135deg,var(--p),var(--a))`}"></div>
</div></section>

<section><div class="wrap">
  <div class="eyebrow">Why neighbors choose us</div>
  <h2>The short version</h2>
  <div class="why">
    ${copy.whyUs.map((w) => `<div><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div>`).join("\n    ")}
  </div>
  ${gallery.length > 2 ? `<div class="gallery">${gallery.slice(1).map((g) => `<div style="background-image:url('${esc(g)}')"></div>`).join("")}</div>` : ""}
</div></section>

${reviews.length ? `<section id="reviews" class="soft"><div class="wrap">
  <div class="eyebrow">Reviews</div>
  <h2>What customers say</h2>
  <div class="grid">
    ${reviews.map((r) => `<figure class="quote"><div class="st">${stars(r.rating)}</div><p>“${esc(trim(r.text, 320))}”</p><cite>— ${esc(r.author)}, via Google</cite></figure>`).join("\n    ")}
  </div>
</div></section>` : ""}

<section id="faq"><div class="wrap" style="max-width:820px">
  <div class="eyebrow">FAQ</div>
  <h2>Common questions</h2>
  ${copy.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n  ")}
</div></section>

<section id="contact" class="soft"><div class="wrap contact">
  <div>
    <div class="eyebrow">Get in touch</div>
    <h2>Visit or call</h2>
    <dl>
      ${lead.phone ? `<dt>Phone</dt><dd><a href="${tel(lead.phone)}">${esc(lead.phone)}</a></dd>` : ""}
      ${lead.address ? `<dt>Address</dt><dd>${esc(lead.address)}</dd>` : ""}
      ${lead.hours?.length ? `<dt>Hours</dt><dd><ul class="hours">${lead.hours.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></dd>` : ""}
    </dl>
  </div>
  <iframe loading="lazy" title="Map" src="https://www.google.com/maps?q=${mapQ}&output=embed"></iframe>
</div></section>
</main>

<footer><div class="wrap">
  <div>© ${new Date().getFullYear()} ${esc(lead.name)}${where ? " · " + esc(where) : ""}</div>
  <div>Concept by <a href="${esc(config.baseUrl)}">${esc(config.studio)}</a> · <a href="${esc(optoutHref)}">Request takedown</a></div>
  ${assets.attributions?.length ? `<div class="attrib" style="flex-basis:100%">Photos: ${esc(assets.attributions.join("; "))}</div>` : ""}
</div></footer>
${lead.phone ? `<a class="callbar" href="${tel(lead.phone)}">Call ${esc(lead.phone)}</a>` : ""}
</body>
</html>
`;
}

function trim(s, n) { return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s; }
function todayHint(hours) {
  const day = new Date().toLocaleDateString("en-US", { weekday: "long" });
  return hours.find((h) => h.startsWith(day)) || hours[0];
}
