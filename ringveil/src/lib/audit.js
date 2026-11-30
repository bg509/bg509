// Fetch a business's current site, score how outdated it is, and pull out the facts
// we need to rebuild it (text, emails, socials, contact form, images, logo).
import * as cheerio from "cheerio";
import { config } from "./config.js";

const SOCIAL_ONLY = /(facebook\.com|instagram\.com|yelp\.com|linktr\.ee|business\.site|google\.com|nextdoor\.com|tiktok\.com)/i;

async function fetchPage(url, timeoutMs = 15000) {
  const started = Date.now();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": config.userAgent, Accept: "text/html" } });
    const html = await res.text();
    return { ok: res.ok, status: res.status, finalUrl: res.url, html, ms: Date.now() - started, headers: res.headers };
  } catch (e) {
    return { ok: false, status: 0, error: e.name === "AbortError" ? "timeout" : e.message, ms: Date.now() - started };
  } finally { clearTimeout(t); }
}

/**
 * Returns { verdict, score, reasons[], facts{} }
 *   verdict: "no_site" | "social_only" | "broken" | "outdated" | "ok"
 *   score:   0-100, higher = more outdated = better prospect
 */
export async function auditSite(lead) {
  const url = (lead.website || "").trim();
  if (!url) return { verdict: "no_site", score: 100, reasons: ["No website listed on Google"], facts: {} };
  if (SOCIAL_ONLY.test(url)) return { verdict: "social_only", score: 90, reasons: [`Website is only a social/listing page (${new URL(url).hostname})`], facts: { socialUrl: url } };

  const page = await fetchPage(url.startsWith("http") ? url : `http://${url}`);
  if (!page.ok) {
    return { verdict: "broken", score: 95, reasons: [`Site did not load (${page.error || "HTTP " + page.status})`], facts: {} };
  }

  const $ = cheerio.load(page.html);
  const reasons = [];
  let score = 0;
  const add = (pts, why) => { score += pts; reasons.push(why); };
  const year = new Date().getFullYear();
  const html = page.html;

  if (!page.finalUrl.startsWith("https://")) add(20, "No HTTPS (browsers show 'Not secure')");
  if (!$('meta[name="viewport"]').length) add(25, "Not mobile-friendly (no viewport tag)");

  const copyright = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/gi)].map((m) => Number(m[1]));
  const latest = copyright.length ? Math.max(...copyright) : null;
  if (latest && latest <= year - 3) add(15, `Copyright footer says ${latest}`);

  const jq = html.match(/jquery[.-]?(\d)\.(\d+)/i);
  if (jq && (Number(jq[1]) < 2 || (Number(jq[1]) === 1 && Number(jq[2]) < 9))) add(10, `Very old jQuery ${jq[1]}.${jq[2]}`);
  if (/<(font|center|marquee|frameset)\b/i.test(html)) add(15, "Uses 1990s-era HTML tags");
  if (/\.swf\b|shockwave/i.test(html)) add(15, "Uses Flash");
  if ($("table").length > 4 && $("div").length < 15) add(10, "Table-based layout");
  if (!$("title").text().trim()) add(5, "Missing page title");
  if (!$('meta[name="description"]').attr("content")) add(5, "Missing meta description (weak on Google)");
  if (page.ms > 4000) add(10, `Slow: ${(page.ms / 1000).toFixed(1)}s to load HTML`);
  if (Buffer.byteLength(html) < 1500) add(10, "Almost no content on the page");
  const gen = $('meta[name="generator"]').attr("content") || "";
  const wp = gen.match(/WordPress (\d+)\./i);
  if (wp && Number(wp[1]) < 5) add(10, `Running ${gen}`);
  if (/frontpage|dreamweaver|iweb|homestead|angelfire/i.test(gen + html.slice(0, 4000))) add(15, `Built with a discontinued tool (${gen || "legacy builder"})`);
  if (!$('a[href^="tel:"]').length) add(5, "Phone number isn't tap-to-call");

  score = Math.min(100, score);
  const facts = extractFacts($, page.finalUrl);
  return { verdict: score >= config.threshold ? "outdated" : "ok", score, reasons, facts, loadMs: page.ms, finalUrl: page.finalUrl };
}

function abs(href, base) {
  try { return new URL(href, base).toString(); } catch { return ""; }
}

export function extractFacts($, baseUrl) {
  const emails = new Set();
  $('a[href^="mailto:"]').each((_, a) => emails.add(($(a).attr("href") || "").slice(7).split("?")[0].trim()));
  const bodyText = $("body").text();
  for (const m of bodyText.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) emails.add(m[0]);

  const links = $("a[href]").map((_, a) => abs($(a).attr("href"), baseUrl)).get();
  const facebook = links.find((l) => /facebook\.com\/(?!sharer|share|plugins|tr\b)/i.test(l)) || "";
  const instagram = links.find((l) => /instagram\.com\/(?!p\/|explore)/i.test(l)) || "";
  const contactPage = links.find((l) => /contact|get-in-touch|request|quote|estimate/i.test(l) && l.startsWith(new URL(baseUrl).origin)) || "";
  const hasForm = $("form textarea").length > 0;

  // Visible text: drop nav/script/style chrome, collapse whitespace.
  const $c = $.root().clone();
  $c.find("script,style,noscript,svg,iframe,nav").remove();
  const text = $c.text().replace(/\s+/g, " ").trim().slice(0, 6000);

  const headings = $("h1,h2,h3").map((_, h) => $(h).text().replace(/\s+/g, " ").trim()).get().filter((h) => h && h.length < 80).slice(0, 25);

  const images = [];
  const og = $('meta[property="og:image"]').attr("content");
  if (og) images.push(abs(og, baseUrl));
  $("img[src]").each((_, img) => {
    const src = abs($(img).attr("src"), baseUrl);
    const w = Number($(img).attr("width") || 0);
    if (!src || /\.(gif|svg)(\?|$)/i.test(src) || /pixel|spacer|icon|sprite|badge|logo/i.test(src)) return;
    if (w && w < 300) return;
    images.push(src);
  });
  let logo = "";
  $("img").each((_, img) => {
    const s = `${$(img).attr("src")} ${$(img).attr("alt")} ${$(img).attr("class")} ${$(img).attr("id")}`;
    if (!logo && /logo/i.test(s)) logo = abs($(img).attr("src"), baseUrl);
  });

  return {
    emails: [...emails].filter((e) => !/example\.|sentry|wixpress|\.png$|\.jpg$/i.test(e)).slice(0, 5),
    facebook, instagram, contactPage: contactPage || (hasForm ? baseUrl : ""), hasFormOnHome: hasForm,
    title: $("title").text().trim(), description: $('meta[name="description"]').attr("content") || "",
    headings, text, images: [...new Set(images)].slice(0, 8), logo,
  };
}

/** For no-site leads: try to find a Facebook/Instagram page so there's a way to reach them. */
export function socialFromLead(lead) {
  const out = {};
  if (/facebook\.com/i.test(lead.website || "")) out.facebook = lead.website;
  if (/instagram\.com/i.test(lead.website || "")) out.instagram = lead.website;
  return out;
}
