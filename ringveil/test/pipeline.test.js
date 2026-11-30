import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { slugify, upsertLead } from "../src/lib/store.js";
import { parseCsv } from "../src/lib/discover.js";
import { auditSite } from "../src/lib/audit.js";
import { templateCopy } from "../src/lib/copy.js";
import { renderSite } from "../src/lib/render.js";
import { draftMessages } from "../src/lib/outreach.js";

const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), "fixtures");

test("slugify strips punctuation and accents", () => {
  assert.match(slugify("Joe's Café & Grill", "Zürich"), /^joes-cafe-and-grill-zurich-[0-9a-f]{4}$/);
});

test("parseCsv handles quoted commas", () => {
  const rows = parseCsv('name,address\n"A, Inc","1 Main St, Town"\n');
  assert.deepEqual(rows, [{ name: "A, Inc", address: "1 Main St, Town" }]);
});

test("upsert merges instead of duplicating", () => {
  const leads = [];
  upsertLead(leads, { name: "X", phone: "555-1" });
  upsertLead(leads, { name: "x", phone: "5551", website: "http://x.test" });
  assert.equal(leads.length, 1);
  assert.equal(leads[0].website, "http://x.test");
});

test("audit flags an outdated site and extracts facts", async () => {
  const srv = http.createServer((req, res) => {
    const f = path.join(FIX, "oldsite", req.url === "/" ? "index.html" : req.url);
    res.end(fs.existsSync(f) ? fs.readFileSync(f) : "");
  }).listen(0);
  const port = srv.address().port;
  try {
    const a = await auditSite({ website: `http://127.0.0.1:${port}/` });
    assert.equal(a.verdict, "outdated");
    assert.ok(a.score >= 60);
    assert.ok(a.facts.contactPage.endsWith("/contact.html"));
    assert.ok(a.facts.facebook.includes("facebook.com/joesplumbing"));
    assert.deepEqual(a.facts.emails, ["joe@joesplumbing.test"]);
  } finally { srv.close(); }
});

test("no-site and social-only verdicts", async () => {
  assert.equal((await auditSite({ website: "" })).verdict, "no_site");
  assert.equal((await auditSite({ website: "https://facebook.com/x" })).verdict, "social_only");
});

test("render escapes data, labels the concept, and is noindex", () => {
  const lead = { name: "<b>Evil</b> Co", slug: "evil-co-0000", city: "Town", phone: "555", category: "Plumber", reviews: [], hours: [] };
  const html = renderSite(lead, templateCopy(lead), {});
  assert.ok(!html.includes("<b>Evil</b>"));
  assert.ok(html.includes('content="noindex, nofollow"'));
  assert.ok(html.includes("not the official site"));
});

test("drafts include preview link and an opt-out", () => {
  const m = draftMessages({ name: "Joe's", slug: "joes-1", audit: { verdict: "no_site" } });
  assert.ok(m.contactForm.includes("/p/joes-1/"));
  assert.ok(m.email.body.includes("/optout/"));
  assert.ok(m.contactForm.split(/\s+/).length < 110);
});
