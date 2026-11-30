// Fill a business's own contact form with the drafted message.
// Default is a DRY RUN: fills the form, saves a screenshot, does not submit.
// Real submission requires the lead to be "approved" AND the --send flag.
// CAPTCHA-protected forms are never bypassed: they're flagged for manual sending.
import fs from "node:fs";
import path from "node:path";
import { config } from "./config.js";
import { OUT_DIR } from "./store.js";

async function launch() {
  let pw;
  try { pw = await import("playwright"); } catch {
    throw new Error("Playwright isn't installed. Run `npm i playwright && npx playwright install chromium`.");
  }
  const opts = { headless: true };
  if (config.chromiumPath) opts.executablePath = config.chromiumPath;
  else if (fs.existsSync("/opt/pw-browsers/chromium")) opts.executablePath = "/opt/pw-browsers/chromium";
  return pw.chromium.launch(opts);
}

const FIELD_RULES = [
  ["email", /e-?mail/i],
  ["phone", /phone|tel|mobile/i],
  ["firstName", /first.?name|fname|given/i],
  ["lastName", /last.?name|lname|surname|family/i],
  ["name", /name|your.?name|full.?name/i],
  ["subject", /subject|topic|regarding/i],
  ["company", /company|business|organi[sz]ation/i],
  ["website", /website|url|site/i],
];

export async function fillContactForm(lead, message, { send = false } = {}) {
  const url = lead.facts?.contactPage;
  if (!url) return { ok: false, reason: "No contact form URL found for this lead" };

  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(1500);

    const captcha = await page.locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], .g-recaptcha, .h-captcha, .cf-turnstile').count();
    // pick the form that contains a textarea
    const form = page.locator("form:has(textarea)").first();
    if (!(await form.count())) return { ok: false, reason: "No form with a message box on the contact page" };

    const [first, ...rest] = config.senderName.split(" ");
    const values = {
      email: config.senderEmail, phone: config.senderPhone, firstName: first, lastName: rest.join(" ") || first,
      name: config.senderName, subject: `New website concept for ${lead.name}`, company: config.studio, website: config.baseUrl,
    };

    const inputs = form.locator("input:not([type=hidden]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=file]), select");
    const filled = [];
    for (let i = 0; i < (await inputs.count()); i++) {
      const el = inputs.nth(i);
      if (!(await el.isVisible())) continue;
      const tag = await el.evaluate((n) => n.tagName.toLowerCase());
      const meta = await el.evaluate((n) => {
        const lbl = n.id ? document.querySelector(`label[for="${CSS.escape(n.id)}"]`)?.textContent : "";
        return [n.name, n.id, n.placeholder, n.getAttribute("aria-label"), n.type, lbl, n.closest("label")?.textContent].filter(Boolean).join(" ");
      });
      if (tag === "select") continue;
      const hit = FIELD_RULES.find(([, re]) => re.test(meta));
      const type = await el.getAttribute("type");
      const key = type === "email" ? "email" : type === "tel" ? "phone" : hit?.[0];
      if (key && values[key]) { await el.fill(values[key]); filled.push(key); }
    }
    await form.locator("textarea").first().fill(message);
    filled.push("message");

    fs.mkdirSync(path.join(OUT_DIR, "forms"), { recursive: true });
    const shot = path.join(OUT_DIR, "forms", `${lead.slug}.png`);
    await page.screenshot({ path: shot, fullPage: true });

    if (captcha) return { ok: false, manual: true, reason: "Form has a CAPTCHA — send this one by hand", screenshot: shot, filled };
    if (!send) return { ok: true, dryRun: true, screenshot: shot, filled };

    const submit = form.locator('button[type=submit], input[type=submit], button:not([type])').first();
    if (!(await submit.count())) return { ok: false, reason: "Couldn't find the submit button", screenshot: shot };
    await Promise.all([page.waitForLoadState("networkidle").catch(() => {}), submit.click()]);
    await page.waitForTimeout(2500);
    const after = path.join(OUT_DIR, "forms", `${lead.slug}-sent.png`);
    await page.screenshot({ path: after, fullPage: true });
    return { ok: true, sent: true, screenshot: after, filled };
  } finally {
    await browser.close();
  }
}

/** Screenshot of a built preview — attach this to FB/IG DMs, it gets far more opens than a bare link. */
export async function screenshotPreview(lead, file) {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    await page.goto("file://" + file, { waitUntil: "load", timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(800);
    const out = path.join(OUT_DIR, "shots", `${lead.slug}.png`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out });
    return out;
  } finally { await browser.close(); }
}
