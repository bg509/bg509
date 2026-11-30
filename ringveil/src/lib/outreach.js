// Outreach drafts + a local review dashboard. Nothing is sent from here.
import fs from "node:fs";
import path from "node:path";
import { config, previewUrl } from "./config.js";
import { OUT_DIR } from "./store.js";
import { esc } from "./render.js";

function firstObservation(lead) {
  const a = lead.audit || {};
  switch (a.verdict) {
    case "no_site": return `I noticed ${lead.name} doesn't have a website yet${lead.rating ? ` — which surprised me with a ${lead.rating}★ rating on Google` : ""}`;
    case "social_only": return `I noticed ${lead.name}'s Google listing points to a social page rather than a website`;
    case "broken": return `I tried to visit ${lead.name}'s website and it wouldn't load for me`;
    default: {
      const r = (a.reasons || [])[0] || "it's a bit dated";
      return `I was looking at ${lead.name}'s website and noticed a couple of things — ${r.charAt(0).toLowerCase() + r.slice(1)}`;
    }
  }
}

/** Three channel-specific drafts. Short, honest, one link, easy out. */
export function draftMessages(lead) {
  const link = previewUrl(lead.slug);
  const me = config.senderName.split(" ")[0];
  const obs = firstObservation(lead);
  const contactLine = [config.senderEmail, config.senderPhone].filter(Boolean).join(" · ");

  const contactForm = `Hi there,

${obs}, so I put together a new version of your site using your Google info and reviews. No cost to look:

${link}

If you'd like it to be your real site, just reply and I'll walk you through it. If not, no worries — you won't hear from me again.

${config.senderName}
${config.studio} — ${contactLine}`;

  const dm = `Hi! ${obs}, so I built you a free website concept from your Google info: ${link}

Happy to make it yours if you like it. If not, no problem — I won't message again. — ${me}, ${config.studio}`;

  const email = {
    subject: `${lead.name.toLowerCase()} website`,
    body: contactForm.replace("Hi there,", `Hi${lead.ownerName ? " " + lead.ownerName.split(" ")[0] : ""},`) +
      `\n\nDon't want emails like this? Reply "remove" or visit ${config.baseUrl}/optout/?site=${encodeURIComponent(lead.slug)}`,
  };
  return { contactForm, dm, email };
}

export function channelsFor(lead) {
  const f = lead.facts || {};
  return {
    contactForm: f.contactPage || "",
    facebook: f.facebook || lead.facebook || "",
    instagram: f.instagram || lead.instagram || "",
    email: (f.emails || lead.emails || [])[0] || "",
    phone: lead.phone || "",
  };
}

const ORDER = ["approved", "drafted", "built", "sent", "sent_manual", "replied", "won", "qualified", "audited", "discovered", "lost", "disqualified", "opted_out"];

export function writeDashboard(leads) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rows = [...leads].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (b.audit?.score || 0) - (a.audit?.score || 0));
  const counts = Object.fromEntries(ORDER.map((s) => [s, leads.filter((l) => l.status === s).length]).filter(([, n]) => n));

  const card = (l) => {
    const ch = channelsFor(l);
    const m = l.messages;
    const link = previewUrl(l.slug);
    const local = `../dist/p/${l.slug}/index.html`;
    return `<article class="lead" data-status="${esc(l.status)}">
  <header>
    <div><h2>${esc(l.name)}</h2><div class="meta">${esc(l.category || "")} · ${esc(l.address || "")}${l.rating ? ` · ${l.rating}★ (${l.reviewCount})` : ""}</div></div>
    <div class="right"><span class="pill s-${esc(l.status)}">${esc(l.status)}</span>${l.audit ? `<span class="score">${l.audit.verdict} · ${l.audit.score}</span>` : ""}</div>
  </header>
  ${l.audit?.reasons?.length ? `<ul class="reasons">${l.audit.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""}
  <div class="links">
    ${l.builtAt ? `<a href="${esc(local)}" target="_blank">Preview (local)</a><a href="${esc(link)}" target="_blank">Live URL</a>` : ""}
    ${l.website ? `<a href="${esc(l.website)}" target="_blank">Current site</a>` : ""}
    ${l.mapsUrl ? `<a href="${esc(l.mapsUrl)}" target="_blank">Google Maps</a>` : ""}
    ${ch.contactForm ? `<a href="${esc(ch.contactForm)}" target="_blank">Contact form</a>` : ""}
    ${ch.facebook ? `<a href="${esc(ch.facebook)}" target="_blank">Facebook</a>` : ""}
    ${ch.instagram ? `<a href="${esc(ch.instagram)}" target="_blank">Instagram</a>` : ""}
    ${ch.email ? `<a href="mailto:${esc(ch.email)}?subject=${encodeURIComponent(m?.email.subject || "")}&body=${encodeURIComponent(m?.email.body || "")}">Email ${esc(ch.email)}</a>` : ""}
  </div>
  ${m ? `<div class="msgs">
    <div><h3>Contact form</h3><textarea readonly>${esc(m.contactForm)}</textarea><button data-copy>Copy</button></div>
    <div><h3>Facebook / Instagram DM</h3><textarea readonly>${esc(m.dm)}</textarea><button data-copy>Copy</button></div>
  </div>` : ""}
  <code class="cmd">npm run rv -- approve ${esc(l.slug)}   ·   npm run rv -- mark ${esc(l.slug)} sent_manual</code>
</article>`;
  };

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>RingVeil Review Queue</title>
<style>
:root{--bg:#f6f7f9;--card:#fff;--ink:#14171c;--mut:#626a78;--line:#e4e7ec;--acc:#3b5bdb}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--card:#181b21;--ink:#e8eaee;--mut:#9aa1ad;--line:#2a2e36;--acc:#7c95ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
.top{padding:24px 16px;max-width:1100px;margin:auto}h1{margin:0 0 6px;font-size:24px}.top p{color:var(--mut);margin:0 0 14px}
.filters{display:flex;flex-wrap:wrap;gap:8px}.filters button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:5px 12px;cursor:pointer}
.filters button.on{background:var(--acc);color:#fff;border-color:var(--acc)}
main{max-width:1100px;margin:auto;padding:0 16px 60px;display:grid;gap:16px}
.lead{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
.lead header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.lead h2{margin:0;font-size:18px}.meta{color:var(--mut);font-size:13px}
.right{display:flex;gap:8px;align-items:center}.pill{font-size:12px;padding:3px 10px;border-radius:999px;background:var(--line)}
.s-approved{background:#2f9e44;color:#fff}.s-drafted{background:#f59f00;color:#111}.s-sent,.s-sent_manual{background:#1c7ed6;color:#fff}.s-replied,.s-won{background:#7048e8;color:#fff}
.score{font-size:12px;color:var(--mut)}.reasons{margin:10px 0;padding-left:18px;color:var(--mut);font-size:13px}
.links{display:flex;flex-wrap:wrap;gap:8px 14px;margin:10px 0}.links a{color:var(--acc);font-size:14px}
.msgs{display:grid;grid-template-columns:1fr 1fr;gap:12px}.msgs h3{font-size:13px;margin:6px 0;color:var(--mut)}
textarea{width:100%;min-height:170px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);padding:10px;font:13px/1.45 system-ui;resize:vertical}
button[data-copy]{margin-top:6px;border:0;background:var(--acc);color:#fff;border-radius:6px;padding:5px 12px;cursor:pointer}
.cmd{display:block;margin-top:10px;font-size:12px;color:var(--mut);overflow-wrap:anywhere}
@media (max-width:720px){.msgs{grid-template-columns:1fr}}
</style></head><body>
<div class="top"><h1>RingVeil review queue</h1>
<p>${leads.length} leads · ${Object.entries(counts).map(([s, n]) => `${n} ${s}`).join(" · ")}. Check each preview before anything goes out.</p>
<div class="filters"><button class="on" data-f="all">All</button>${Object.keys(counts).map((s) => `<button data-f="${s}">${s}</button>`).join("")}</div></div>
<main>${rows.map(card).join("\n")}</main>
<script>
document.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.previousElementSibling.value);b.textContent="Copied";setTimeout(()=>b.textContent="Copy",1200)});
document.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{document.querySelectorAll("[data-f]").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll(".lead").forEach(l=>l.style.display=(b.dataset.f==="all"||l.dataset.status===b.dataset.f)?"":"none")});
</script></body></html>`;
  const file = path.join(OUT_DIR, "review.html");
  fs.writeFileSync(file, html);
  return file;
}
