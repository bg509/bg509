// Tiny JSON-file lead store. One file, human-readable, easy to back up.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
export const DATA_DIR = path.join(ROOT, "data");
export const OUT_DIR = path.join(ROOT, "out");
export const DIST_DIR = path.join(ROOT, "dist");

const LEADS_FILE = path.join(DATA_DIR, "leads.json");
const SUPPRESS_FILE = path.join(DATA_DIR, "suppression.json");

// Lead lifecycle:
// discovered -> audited -> (disqualified) | qualified -> built -> drafted
//   -> approved -> sent | sent_manual -> replied | won | lost | opted_out
export const STATUSES = [
  "discovered", "audited", "disqualified", "qualified", "built", "drafted",
  "approved", "sent", "sent_manual", "replied", "won", "lost", "opted_out",
];

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

export function loadLeads() { return readJson(LEADS_FILE, []); }
export function saveLeads(leads) { writeJson(LEADS_FILE, leads); }

export function slugify(name, city = "") {
  const base = `${name} ${city}`.toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 48).replace(/-+$/, "");
  // short hash keeps preview URLs unguessable-ish and collision free
  const h = crypto.createHash("sha1").update(`${name}|${city}`).digest("hex").slice(0, 4);
  return `${base}-${h}`;
}

/** Insert or merge a lead keyed by placeId, else by normalized name+phone. */
export function upsertLead(leads, lead) {
  const key = (l) => l.placeId || `${(l.name || "").toLowerCase()}|${(l.phone || "").replace(/\D/g, "")}`;
  const k = key(lead);
  const existing = leads.find((l) => key(l) === k);
  if (existing) {
    // never downgrade status or clobber work already done
    for (const [f, v] of Object.entries(lead)) {
      if (v !== undefined && v !== null && v !== "" && (existing[f] === undefined || existing[f] === null || existing[f] === "")) existing[f] = v;
    }
    return existing;
  }
  const now = new Date().toISOString();
  const fresh = { status: "discovered", createdAt: now, history: [], ...lead };
  fresh.slug ||= slugify(fresh.name, fresh.city || "");
  leads.push(fresh);
  return fresh;
}

export function setStatus(lead, status, note = "") {
  if (!STATUSES.includes(status)) throw new Error(`Unknown status "${status}". Use one of: ${STATUSES.join(", ")}`);
  lead.history ||= [];
  lead.history.push({ at: new Date().toISOString(), from: lead.status, to: status, note });
  lead.status = status;
}

export function findLead(leads, ref) {
  return leads.find((l) => l.slug === ref || l.placeId === ref) ||
    leads.find((l) => (l.name || "").toLowerCase() === String(ref).toLowerCase());
}

// --- Suppression list: anyone who opts out is never contacted again. ---
export function loadSuppression() { return readJson(SUPPRESS_FILE, []); }
export function suppress(entry) {
  const list = loadSuppression();
  const norm = normalizeSuppress(entry);
  if (!list.includes(norm)) list.push(norm);
  writeJson(SUPPRESS_FILE, list);
}
function normalizeSuppress(s) {
  return String(s).toLowerCase().trim()
    .replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
}
export function isSuppressed(lead) {
  const list = new Set(loadSuppression());
  const candidates = [
    lead.slug, lead.placeId, lead.name, lead.phone && lead.phone.replace(/\D/g, ""),
    lead.website, ...(lead.emails || []),
  ].filter(Boolean).map(normalizeSuppress);
  return candidates.some((c) => list.has(c));
}
