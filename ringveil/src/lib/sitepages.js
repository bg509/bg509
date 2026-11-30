// The public ringveil.com pages: home, /claim, /optout, robots.txt, _headers.
// Owners who click through from a preview land here, so it has to look legit.
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { DIST_DIR } from "./store.js";
import { esc } from "./render.js";

const shell = (title, body, extraHead = "") => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(config.studio)} builds fast, modern websites for local businesses — and shows you yours before you pay a cent.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
${extraHead}
<style>
:root{--bg:#fbfaf7;--ink:#14161b;--mut:#5d6470;--line:#e7e4dd;--acc:#c8553d;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#111215;--ink:#eceae5;--mut:#a3a8b1;--line:#2a2b30;--acc:#ff8a6b;--card:#18191d}}
*{box-sizing:border-box;margin:0;padding:0}body{background:var(--bg);color:var(--ink);font:17px/1.65 Inter,system-ui,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:0 20px}a{color:var(--acc)}
nav{display:flex;justify-content:space-between;align-items:center;padding:22px 0}
.logo{font-family:Fraunces,serif;font-weight:700;font-size:22px;color:var(--ink);text-decoration:none;letter-spacing:-.02em}
.logo span{color:var(--acc)}
h1,h2,h3{font-family:Fraunces,Georgia,serif;line-height:1.12;letter-spacing:-.015em}
h1{font-size:clamp(38px,6.5vw,68px);margin:56px 0 22px;max-width:820px}
.lede{font-size:clamp(18px,2.3vw,22px);color:var(--mut);max-width:680px}
.btn{display:inline-block;background:var(--acc);color:#fff;text-decoration:none;font-weight:600;padding:14px 24px;border-radius:999px;margin-top:28px;border:0;font-size:16px;cursor:pointer}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:80px 0}
.step{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:26px}
.step b{display:block;font-family:Fraunces,serif;font-size:34px;color:var(--acc)}.step h3{margin:6px 0}.step p{color:var(--mut);font-size:16px}
.band{border-top:1px solid var(--line);padding:56px 0}.band h2{font-size:32px;margin-bottom:12px}.band p{color:var(--mut);max-width:680px}
form{display:grid;gap:14px;max-width:560px;margin-top:24px}
label{font-weight:500;font-size:15px}input,textarea{width:100%;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font:inherit}
textarea{min-height:120px}
footer{border-top:1px solid var(--line);padding:30px 0;color:var(--mut);font-size:14px;margin-top:60px}
@media (max-width:760px){.steps{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<nav><a class="logo" href="/">Ring<span>Veil</span></a><a href="mailto:${esc(config.senderEmail)}">${esc(config.senderEmail)}</a></nav>
${body}
<footer>© ${new Date().getFullYear()} ${esc(config.studio)} · <a href="/optout/">Opt out / take down a concept</a></footer>
</div></body></html>`;

const home = () => shell(`${config.studio} — websites for local businesses`, `
<h1>We build your new website first. You decide after.</h1>
<p class="lede">${esc(config.studio)} rebuilds websites for local businesses using your real details — your services, hours, reviews and photos. If you got a link from us, that concept was made just for you. Like it? It can be live this week.</p>
<a class="btn" href="/claim/">I got a concept — let's talk</a>
<div class="steps">
  <div class="step"><b>1</b><h3>We build it</h3><p>A fast, mobile-friendly site built from your Google listing and current site. No forms to fill out.</p></div>
  <div class="step"><b>2</b><h3>You look</h3><p>No call, no pitch deck. Open the link on your phone and see your business the way customers will.</p></div>
  <div class="step"><b>3</b><h3>We launch it</h3><p>Say the word and we connect your domain, make your edits, and keep it running.</p></div>
</div>
<div class="band"><h2>Why we do it this way</h2><p>Most owners don't have time to describe what they want from a website. So we show you instead. If it's not for you, ignore it, or <a href="/optout/">ask us to take it down</a> and we'll remove it and never contact you again.</p></div>
`);

const claim = () => {
  const action = config.claimEndpoint
    ? `<form method="POST" action="${esc(config.claimEndpoint)}">`
    : `<form onsubmit="event.preventDefault();var f=new FormData(this);location.href='mailto:${esc(config.senderEmail)}?subject='+encodeURIComponent('Claim: '+f.get('site'))+'&body='+encodeURIComponent('Name: '+f.get('name')+'\\nPhone: '+f.get('phone')+'\\nEmail: '+f.get('email')+'\\n\\n'+f.get('notes'))">`;
  return shell(`Make it yours — ${config.studio}`, `
<h1>Let's make it yours.</h1>
<p class="lede">Tell us how to reach you. We'll walk you through pricing, changes you'd like, and getting it live on your own domain — usually within a few days.</p>
${action}
  <input type="hidden" name="site" id="site">
  <label>Your name<input name="name" required autocomplete="name"></label>
  <label>Best phone<input name="phone" type="tel" autocomplete="tel"></label>
  <label>Email<input name="email" type="email" required autocomplete="email"></label>
  <label>Anything you'd change?<textarea name="notes"></textarea></label>
  <button class="btn" type="submit">Send</button>
</form>
<script>document.getElementById('site').value=new URLSearchParams(location.search).get('site')||'';</script>`);
};

const optout = () => {
  const action = config.claimEndpoint
    ? `<form method="POST" action="${esc(config.claimEndpoint)}">`
    : `<form onsubmit="event.preventDefault();var f=new FormData(this);location.href='mailto:${esc(config.senderEmail)}?subject='+encodeURIComponent('OPT OUT: '+f.get('site'))+'&body='+encodeURIComponent('Please remove the concept for '+f.get('site')+' and do not contact us again. '+f.get('notes'))">`;
  return shell(`Opt out — ${config.studio}`, `
<h1>No problem.</h1>
<p class="lede">We'll take the concept down within 24 hours and add you to our do-not-contact list. Sorry for the bother.</p>
${action}
  <input type="hidden" name="type" value="optout">
  <label>Which business / link?<input name="site" id="site" required></label>
  <label>Anything else? (optional)<textarea name="notes"></textarea></label>
  <button class="btn" type="submit">Remove it</button>
</form>
<script>document.getElementById('site').value=new URLSearchParams(location.search).get('site')||'';</script>`);
};

export function writeSitePages() {
  const w = (rel, s) => { const f = path.join(DIST_DIR, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); };
  w("index.html", home());
  w("claim/index.html", claim());
  w("optout/index.html", optout());
  w("robots.txt", "User-agent: *\nDisallow: /p/\n");
  // Cloudflare Pages / Netlify: keep previews out of search engines, and only previews.
  w("_headers", "/p/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n");
  w("404.html", shell("Not found", `<h1>That concept isn't here.</h1><p class="lede">It may have been taken down at the owner's request. <a href="/">Back to ${esc(config.studio)}</a></p>`));
}
