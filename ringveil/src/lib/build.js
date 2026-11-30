// Build one lead's preview site into dist/p/<slug>/
import fs from "node:fs";
import path from "node:path";
import { DIST_DIR } from "./store.js";
import { config } from "./config.js";
import { downloadPlacePhoto } from "./discover.js";
import { writeCopy } from "./copy.js";
import { renderSite } from "./render.js";

async function downloadImage(url, dest) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": config.userAgent } });
    const type = res.headers.get("content-type") || "";
    if (!res.ok || !type.startsWith("image/")) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 15_000) return false; // skip icons/thumbnails
    fs.writeFileSync(dest, buf);
    return true;
  } catch { return false; }
}

export async function buildLead(lead, { rewriteCopy = false } = {}) {
  const dir = path.join(DIST_DIR, "p", lead.slug);
  const imgDir = path.join(dir, "img");
  fs.mkdirSync(imgDir, { recursive: true });

  if (!lead.copy || rewriteCopy) lead.copy = await writeCopy(lead);

  // Images: the business's own site images first, then Google Places photos (with attribution).
  const assets = { gallery: [], attributions: [] };
  let n = 0;
  for (const src of lead.facts?.images || []) {
    if (n >= 6) break;
    const file = `photo-${n}.jpg`;
    if (await downloadImage(src, path.join(imgDir, file))) { assets.gallery.push(`img/${file}`); n++; }
  }
  if (n < 3 && config.placesKey) {
    for (const ref of lead.photoRefs || []) {
      if (n >= 6) break;
      const file = `photo-${n}.jpg`;
      if (await downloadPlacePhoto(ref.name, path.join(imgDir, file))) {
        assets.gallery.push(`img/${file}`);
        if (ref.attribution) assets.attributions.push(ref.attribution);
        n++;
      }
    }
  }
  if (lead.facts?.logo && (await downloadImage(lead.facts.logo, path.join(imgDir, "logo")))) assets.logo = "img/logo";
  assets.hero = assets.gallery[0];
  assets.attributions = [...new Set(assets.attributions)];

  fs.writeFileSync(path.join(dir, "index.html"), renderSite(lead, lead.copy, assets));
  lead.builtAt = new Date().toISOString();
  return dir;
}
