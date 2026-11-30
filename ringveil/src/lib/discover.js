// Lead discovery: Google Places API (New) text search, or CSV import from any scraper
// (gosom/google-maps-scraper, omkarcloud, Apify actors, Outscraper...).
import fs from "node:fs";
import { config } from "./config.js";

const FIELDS = [
  "places.id", "places.displayName", "places.formattedAddress", "places.addressComponents",
  "places.nationalPhoneNumber", "places.internationalPhoneNumber", "places.websiteUri",
  "places.rating", "places.userRatingCount", "places.regularOpeningHours",
  "places.primaryType", "places.primaryTypeDisplayName", "places.types", "places.googleMapsUri",
  "places.businessStatus", "places.editorialSummary", "places.reviews", "places.photos",
  "nextPageToken",
].join(",");

export async function searchPlaces(query, { limit = 20 } = {}) {
  if (!config.placesKey) throw new Error("GOOGLE_PLACES_API_KEY is not set (see .env.example), or use `import --csv`.");
  const out = [];
  let pageToken;
  do {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": config.placesKey,
        "X-Goog-FieldMask": FIELDS,
      },
      body: JSON.stringify({ textQuery: query, pageSize: Math.min(20, limit - out.length), pageToken }),
    });
    if (!res.ok) throw new Error(`Places API ${res.status}: ${await res.text()}`);
    const json = await res.json();
    for (const p of json.places || []) out.push(fromPlace(p));
    pageToken = json.nextPageToken;
  } while (pageToken && out.length < limit);
  return out.filter((l) => l.businessStatus !== "CLOSED_PERMANENTLY");
}

function component(p, type) {
  return (p.addressComponents || []).find((c) => (c.types || []).includes(type))?.longText || "";
}

function fromPlace(p) {
  return {
    source: "google_places",
    placeId: p.id,
    name: p.displayName?.text || "",
    category: p.primaryTypeDisplayName?.text || (p.types || [])[0] || "",
    primaryType: p.primaryType || "",
    types: p.types || [],
    address: p.formattedAddress || "",
    city: component(p, "locality"),
    state: component(p, "administrative_area_level_1"),
    phone: p.nationalPhoneNumber || p.internationalPhoneNumber || "",
    website: p.websiteUri || "",
    rating: p.rating ?? null,
    reviewCount: p.userRatingCount ?? 0,
    hours: p.regularOpeningHours?.weekdayDescriptions || [],
    mapsUrl: p.googleMapsUri || "",
    businessStatus: p.businessStatus || "",
    summary: p.editorialSummary?.text || "",
    reviews: (p.reviews || []).slice(0, 5).map((r) => ({
      author: r.authorAttribution?.displayName || "Google reviewer",
      rating: r.rating,
      text: r.originalText?.text || r.text?.text || "",
      when: r.relativePublishTimeDescription || "",
    })).filter((r) => r.text && r.rating >= 4),
    photoRefs: (p.photos || []).slice(0, 6).map((ph) => ({
      name: ph.name,
      attribution: (ph.authorAttributions || []).map((a) => a.displayName).join(", "),
    })),
  };
}

/** Download a Places photo to a local file (key never ends up in the public site). */
export async function downloadPlacePhoto(photoName, destFile, maxWidth = 1600) {
  const url = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidth}&key=${config.placesKey}`;
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) return false;
  fs.writeFileSync(destFile, Buffer.from(await res.arrayBuffer()));
  return true;
}

// ---------- CSV import ----------
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

const pick = (row, ...names) => {
  for (const n of names) if (row[n]) return row[n];
  return "";
};

export function importCsv(file) {
  const rows = parseCsv(fs.readFileSync(file, "utf8"));
  return rows.map((r) => ({
    source: "csv",
    placeId: pick(r, "place_id", "placeid", "google_id", "cid") || undefined,
    name: pick(r, "name", "title", "business_name", "business"),
    category: pick(r, "category", "type", "main_category", "categories").split(/[,;]/)[0],
    address: pick(r, "address", "full_address", "formatted_address", "street"),
    city: pick(r, "city", "locality"),
    state: pick(r, "state", "region"),
    phone: pick(r, "phone", "phone_number", "international_phone_number"),
    website: pick(r, "website", "site", "url", "web_site"),
    rating: Number(pick(r, "rating", "review_rating", "stars")) || null,
    reviewCount: Number(pick(r, "review_count", "reviews", "reviews_count", "user_ratings_total")) || 0,
    mapsUrl: pick(r, "link", "google_maps_url", "maps_url", "url_google"),
    emails: pick(r, "email", "emails").split(/[,;\s]+/).filter((e) => e.includes("@")),
    facebook: pick(r, "facebook"),
    instagram: pick(r, "instagram"),
    hours: [], reviews: [], photoRefs: [],
  })).filter((l) => l.name);
}
