#!/usr/bin/env node
// RingVeil prospector CLI.  Run `npm run rv -- help`.
import fs from "node:fs";
import path from "node:path";
import { config, previewUrl } from "./lib/config.js";
import {
  loadLeads, saveLeads, upsertLead, setStatus, findLead, suppress, isSuppressed, DIST_DIR,
} from "./lib/store.js";
import { searchPlaces, importCsv } from "./lib/discover.js";
import { auditSite, socialFromLead } from "./lib/audit.js";
import { buildLead } from "./lib/build.js";
import { draftMessages, channelsFor, writeDashboard } from "./lib/outreach.js";
import { writeSitePages } from "./lib/sitepages.js";

const HELP = `
RingVeil prospector — send value, not cold calls.

  discover "<query>" [--limit 20]   Find businesses via Google Places ("roofers in Tulsa OK")
  import <file.csv>                 Import leads from any Google Maps scraper CSV
  audit [--all]                     Score each lead's current website (no site / broken / outdated)
  build [slug...] [--rewrite]       Build concept sites into dist/p/<slug>/ for qualified leads
  draft                             Write contact-form + DM + email drafts for built leads
  review                            Regenerate out/review.html (your local approval queue)
  shots [slug...]                   Screenshot previews into out/shots/ (attach these to DMs)
  approve <slug...>                 Mark leads as reviewed and OK to contact
  submit <slug> [--send]            Fill the lead's contact form (dry run unless --send)
  submit-approved [--send]          Same, for every approved lead (capped by MAX_SENDS_PER_RUN)
  mark <slug> <status> [note]       e.g. sent_manual, replied, won, lost
  optout <slug|domain|email|phone>  Suppress forever + take the preview down
  site                              Write the ringveil.com home/claim/optout pages into dist/
  run "<query>" [--limit 20]        discover → audit → build → draft → review in one go
  list                              Print a table of leads
`;

const args = process.argv.slice(2);
const cmd = args[0];
const flag = (name) => args.includes(`--${name}`);
const opt = (name, d) => { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : d; };
const VALUE_FLAGS = new Set(["--limit"]);
const positional = () => args.slice(1).filter((a, i, arr) => !a.startsWith("--") && !VALUE_FLAGS.has(arr[i - 1]));

async function discover(query, limit) {
  const leads = loadLeads();
  const found = await searchPlaces(query, { limit });
  let added = 0;
  for (const f of found) { const before = leads.length; upsertLead(leads, f); if (leads.length > before) added++; }
  saveLeads(leads);
  console.log(`Found ${found.length} businesses for "${query}" (${added} new).`);
}

async function audit(all) {
  const leads = loadLeads();
  const todo = leads.filter((l) => all || l.status === "discovered");
  for (const l of todo) {
    if (isSuppressed(l)) { setStatus(l, "opted_out", "on suppression list"); continue; }
    process.stdout.write(`Auditing ${l.name}… `);
    const a = await auditSite(l);
    l.audit = { verdict: a.verdict, score: a.score, reasons: a.reasons, loadMs: a.loadMs, at: new Date().toISOString() };
    l.facts = { ...(l.facts || {}), ...a.facts, ...socialFromLead(l) };
    const qualified = a.verdict !== "ok";
    setStatus(l, qualified ? "qualified" : "disqualified", `${a.verdict} (${a.score})`);
    console.log(`${a.verdict} · ${a.score}${a.reasons.length ? " · " + a.reasons.slice(0, 2).join("; ") : ""}`);
    saveLeads(leads);
  }
  if (!todo.length) console.log("Nothing to audit (new leads only — use --all to re-audit).");
}

async function build(slugs, rewrite) {
  const leads = loadLeads();
  const todo = slugs.length ? slugs.map((s) => findLead(leads, s)).filter(Boolean) : leads.filter((l) => l.status === "qualified");
  for (const l of todo) {
    if (isSuppressed(l)) continue;
    process.stdout.write(`Building ${l.name}… `);
    try {
      await buildLead(l, { rewriteCopy: rewrite });
      if (["qualified", "audited", "discovered"].includes(l.status)) setStatus(l, "built");
      console.log(`${previewUrl(l.slug)}  (copy: ${l.copy.writtenBy})`);
    } catch (e) { console.log(`failed: ${e.message}`); }
    saveLeads(leads);
  }
  writeSitePages();
  if (!todo.length) console.log("Nothing to build. Run `audit` first, or pass slugs.");
}

function draft() {
  const leads = loadLeads();
  let n = 0;
  for (const l of leads.filter((x) => x.builtAt && ["built", "drafted"].includes(x.status))) {
    l.messages = draftMessages(l);
    l.channels = channelsFor(l);
    if (l.status === "built") setStatus(l, "drafted");
    n++;
  }
  saveLeads(leads);
  console.log(`Drafted outreach for ${n} leads.`);
}

function review() {
  const file = writeDashboard(loadLeads());
  console.log(`Review queue: ${file}`);
}

async function submitOne(l, send) {
  const { fillContactForm } = await import("./lib/submit.js");
  if (isSuppressed(l)) return console.log(`${l.name}: suppressed, skipping.`);
  if (send && l.status !== "approved") return console.log(`${l.name}: not approved yet (status: ${l.status}). Run \`approve ${l.slug}\` after checking the preview.`);
  if (!l.messages) l.messages = draftMessages(l);
  const r = await fillContactForm(l, l.messages.contactForm, { send });
  if (r.sent) { setStatus(l, "sent", "contact form"); l.sentAt = new Date().toISOString(); }
  console.log(`${l.name}: ${r.sent ? "SENT" : r.dryRun ? "dry run OK (not sent)" : r.reason}${r.screenshot ? " · " + r.screenshot : ""}`);
  return r;
}

async function main() {
  switch (cmd) {
    case "discover": return discover(args[1], Number(opt("limit", 20)));
    case "import": {
      const leads = loadLeads();
      const rows = importCsv(args[1]);
      rows.forEach((r) => upsertLead(leads, r));
      saveLeads(leads);
      return console.log(`Imported ${rows.length} rows from ${args[1]}.`);
    }
    case "audit": return audit(flag("all"));
    case "build": return build(positional(), flag("rewrite"));
    case "draft": return draft();
    case "review": return review();
    case "shots": {
      const { screenshotPreview } = await import("./lib/submit.js");
      const leads = loadLeads();
      const sl = positional();
      for (const l of (sl.length ? sl.map((s) => findLead(leads, s)) : leads.filter((x) => x.builtAt)).filter(Boolean)) {
        console.log(await screenshotPreview(l, path.join(DIST_DIR, "p", l.slug, "index.html")));
      }
      return;
    }
    case "approve": {
      const leads = loadLeads();
      for (const s of positional()) {
        const l = findLead(leads, s);
        if (!l) { console.log(`No lead "${s}"`); continue; }
        if (!l.builtAt) { console.log(`${l.name}: build it first`); continue; }
        if (!l.messages) { l.messages = draftMessages(l); l.channels = channelsFor(l); }
        setStatus(l, "approved"); console.log(`Approved ${l.name}`);
      }
      saveLeads(leads); return review();
    }
    case "submit": {
      const leads = loadLeads();
      const l = findLead(leads, args[1]);
      if (!l) return console.log(`No lead "${args[1]}"`);
      await submitOne(l, flag("send"));
      saveLeads(leads); return review();
    }
    case "submit-approved": {
      const leads = loadLeads();
      const queue = leads.filter((l) => l.status === "approved" && l.facts?.contactPage).slice(0, config.maxSends);
      for (const l of queue) {
        await submitOne(l, flag("send"));
        saveLeads(leads);
        await new Promise((r) => setTimeout(r, 20000 + Math.random() * 40000)); // be a human-paced sender
      }
      const manual = leads.filter((l) => l.status === "approved" && !l.facts?.contactPage);
      if (manual.length) console.log(`\n${manual.length} approved leads have no web form — send via FB/IG/email from out/review.html.`);
      return review();
    }
    case "mark": {
      const leads = loadLeads();
      const l = findLead(leads, args[1]);
      if (!l) return console.log(`No lead "${args[1]}"`);
      setStatus(l, args[2], args.slice(3).join(" "));
      if (args[2] === "opted_out") { suppress(l.slug); fs.rmSync(path.join(DIST_DIR, "p", l.slug), { recursive: true, force: true }); }
      saveLeads(leads); console.log(`${l.name} → ${args[2]}`); return review();
    }
    case "optout": {
      const ref = args[1];
      const leads = loadLeads();
      const l = findLead(leads, ref);
      suppress(ref);
      if (l) {
        [l.slug, l.website, l.phone && l.phone.replace(/\D/g, ""), ...(l.facts?.emails || [])].filter(Boolean).forEach(suppress);
        setStatus(l, "opted_out", "owner request");
        fs.rmSync(path.join(DIST_DIR, "p", l.slug), { recursive: true, force: true });
        saveLeads(leads);
        review();
      }
      return console.log(`Suppressed "${ref}"${l ? ` and removed ${previewUrl(l.slug)} — redeploy to take it offline` : ""}.`);
    }
    case "site": writeSitePages(); return console.log(`Wrote ringveil.com pages to ${DIST_DIR}`);
    case "run":
      await discover(args[1], Number(opt("limit", 20)));
      await audit(false); await build([], false); draft(); return review();
    case "list": {
      const rows = loadLeads().map((l) => ({ slug: l.slug, name: l.name.slice(0, 32), status: l.status, verdict: l.audit?.verdict || "", score: l.audit?.score ?? "", form: l.facts?.contactPage ? "y" : "", fb: l.facts?.facebook ? "y" : "", ig: l.facts?.instagram ? "y" : "" }));
      return console.table(rows);
    }
    default: console.log(HELP);
  }
}

main().catch((e) => { console.error("Error:", e.message); process.exit(1); });
