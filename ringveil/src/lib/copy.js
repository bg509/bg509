// Site copy. Claude writes it from the business's real facts; a deterministic
// template is used when no API key is configured.
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";

export const PALETTES = ["navy-gold", "forest", "charcoal-orange", "teal", "plum", "brick", "slate-blue", "espresso"];

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["seoTitle", "metaDescription", "heroHeadline", "heroSubhead", "primaryCta", "services", "aboutParagraphs", "whyUs", "faq", "palette"],
  properties: {
    seoTitle: { type: "string", description: "<= 60 chars: Business Name | Main service in City" },
    metaDescription: { type: "string", description: "<= 155 chars" },
    heroHeadline: { type: "string", description: "<= 8 words, specific to this business" },
    heroSubhead: { type: "string", description: "1 sentence, mentions the city/area" },
    primaryCta: { type: "string", description: "2-4 words, e.g. 'Call for a free quote'" },
    services: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["name", "description"],
        properties: { name: { type: "string" }, description: { type: "string" } },
      },
    },
    aboutParagraphs: { type: "array", items: { type: "string" } },
    whyUs: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "text"],
        properties: { title: { type: "string" }, text: { type: "string" } },
      },
    },
    faq: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["q", "a"],
        properties: { q: { type: "string" }, a: { type: "string" } },
      },
    },
    palette: { type: "string", enum: PALETTES },
  },
};

const SYSTEM = `You write website copy for small local businesses. You are rebuilding a business's website as a concept to show the owner.

Rules:
- Use ONLY facts present in the provided data. Never invent prices, years in business, licenses, certifications, awards, staff names, guarantees or service areas that are not stated.
- Where a fact is unknown, write around it (e.g. "Call for current pricing") instead of guessing.
- Services: 3-6 items drawn from the existing site text, headings, category and reviews. Descriptions are one or two plain sentences.
- About: 2 short paragraphs. whyUs: exactly 3 items grounded in the data (reviews, rating, hours, location). FAQ: 3-4 practical questions answerable from the data.
- Voice: warm, plain, local. No hype words ("cutting-edge", "world-class", "unparalleled"), no emojis.
- Pick the palette that best fits the trade and any colors in the existing brand.`;

let client;
export async function writeCopy(lead) {
  if (!config.hasClaude) return templateCopy(lead);
  client ||= new Anthropic();
  const facts = {
    name: lead.name, category: lead.category, address: lead.address, city: lead.city, state: lead.state,
    phone: lead.phone, hours: lead.hours, rating: lead.rating, reviewCount: lead.reviewCount,
    googleSummary: lead.summary, reviews: (lead.reviews || []).map((r) => r.text).slice(0, 5),
    existingSite: lead.facts ? {
      title: lead.facts.title, description: lead.facts.description,
      headings: lead.facts.headings, text: lead.facts.text,
    } : null,
  };
  const res = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: "user", content: `Business data (JSON):\n${JSON.stringify(facts, null, 2)}` }],
  });
  if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") {
    console.warn(`  ! Claude stopped (${res.stop_reason}) for ${lead.name}; using template copy`);
    return templateCopy(lead);
  }
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return { ...JSON.parse(text), writtenBy: "claude" };
  } catch {
    console.warn(`  ! Could not parse Claude output for ${lead.name}; using template copy`);
    return templateCopy(lead);
  }
}

const TRADE = [
  [/plumb/i, "Plumbing", "Fast, honest plumbing", ["Leak & pipe repair", "Drain cleaning", "Water heaters", "Fixture installation"], "brick"],
  [/electric/i, "Electrical", "Safe, reliable electrical work", ["Repairs & troubleshooting", "Panel upgrades", "Lighting", "Outlets & wiring"], "charcoal-orange"],
  [/roof/i, "Roofing", "Roofs built to last", ["Roof repair", "Roof replacement", "Inspections", "Gutters"], "slate-blue"],
  [/hvac|heating|air cond/i, "Heating & Cooling", "Comfort, all year round", ["AC repair", "Furnace service", "Installations", "Maintenance plans"], "teal"],
  [/landscap|lawn|garden/i, "Landscaping", "Yards your neighbors will notice", ["Lawn care", "Landscape design", "Seasonal cleanup", "Irrigation"], "forest"],
  [/restaurant|cafe|diner|grill|pizza|bakery|food|bar\b/i, "Restaurant", "Good food, made right here", ["Dine in", "Takeout", "Catering", "Daily specials"], "espresso"],
  [/salon|barber|hair|nail|spa|beauty/i, "Salon", "Look and feel your best", ["Cuts & styling", "Color", "Treatments", "Special occasions"], "plum"],
  [/dent/i, "Dental", "Gentle, modern dental care", ["Cleanings & exams", "Fillings", "Cosmetic dentistry", "Emergency visits"], "teal"],
  [/auto|mechanic|car repair|tire/i, "Auto Repair", "Honest auto repair", ["Diagnostics", "Brakes", "Oil changes", "Tires & alignment"], "charcoal-orange"],
  [/clean/i, "Cleaning", "Spotless, every time", ["Home cleaning", "Deep cleans", "Move-in / move-out", "Office cleaning"], "teal"],
];

export function templateCopy(lead) {
  const cat = `${lead.category} ${lead.primaryType || ""} ${(lead.types || []).join(" ")}`;
  const [, label, headline, services, palette] = TRADE.find(([re]) => re.test(cat)) || [null, lead.category || "Local business", "Local, trusted, easy to reach", ["Our services", "Free estimates", "Friendly service", "Local & reliable"], "navy-gold"];
  const where = lead.city || "your area";
  const fromSite = (lead.facts?.headings || []).filter((h) => h.split(" ").length <= 5 && !/home|welcome|contact|about|menu/i.test(h)).slice(0, 6);
  const svc = (fromSite.length >= 3 ? fromSite : services).map((name) => ({ name, description: `Ask us about ${name.toLowerCase()} — call ${lead.phone || "us"} for details.` }));
  const ratingLine = lead.rating ? `Rated ${lead.rating} stars by ${lead.reviewCount} customers on Google.` : `Locally owned and serving ${where}.`;
  return {
    seoTitle: `${lead.name} | ${label} in ${where}`.slice(0, 60),
    metaDescription: `${lead.name} — ${label.toLowerCase()} in ${where}. ${ratingLine}`.slice(0, 155),
    heroHeadline: `${headline} in ${where}`,
    heroSubhead: lead.summary || `${lead.name} has been serving neighbors across ${where}. ${ratingLine}`,
    primaryCta: lead.phone ? "Call now" : "Get in touch",
    services: svc,
    aboutParagraphs: [
      lead.facts?.description || `${lead.name} is a ${label.toLowerCase()} business based in ${where}.`,
      `Have a question? Give us a call${lead.phone ? ` at ${lead.phone}` : ""} — we're happy to help.`,
    ],
    whyUs: [
      { title: lead.rating ? `${lead.rating}★ on Google` : "Local", text: ratingLine },
      { title: "Easy to reach", text: lead.phone ? `Call ${lead.phone} and talk to a real person.` : "Reach out any time." },
      { title: "Right here in " + where, text: lead.address || `Proudly serving ${where}.` },
    ],
    faq: [
      { q: "How do I get started?", a: lead.phone ? `Call ${lead.phone} and we'll take it from there.` : "Send us a message and we'll get back to you." },
      { q: "Where are you located?", a: lead.address || `We serve ${where} and nearby.` },
      { q: "What are your hours?", a: lead.hours?.length ? lead.hours.join("; ") : "Call for current hours." },
    ],
    palette,
    writtenBy: "template",
  };
}
