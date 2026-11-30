# RingVeil Prospector

Send value, not cold calls. This tool finds local businesses with **no website, a
broken one, or an outdated one**. It rebuilds each site from the business's real
details, hosts the concept at `https://ringveil.com/p/<business>/`, and drafts a
short note that you send through the business's own contact form, Facebook or
Instagram.

```
discover ─▶ audit ─▶ build ─▶ draft ─▶ YOU REVIEW ─▶ approve ─▶ send ─▶ track
 Places      score     site     msgs    out/review.html          form / DM
```

## Setup

```bash
cd ringveil
npm install
cp .env.example .env        # fill in the keys below
```

| Variable | Needed for |
|---|---|
| `GOOGLE_PLACES_API_KEY` | `discover`, plus Google photos. Enable **Places API (New)** in Google Cloud. |
| `ANTHROPIC_API_KEY` | Claude writes each site's copy from the business's facts. Without a key, template copy is used. |
| `SENDER_NAME`, `SENDER_EMAIL`, `SENDER_PHONE` | Your signature in outreach, and on the claim and opt-out pages. |
| `CLAIM_FORM_ENDPOINT` | Optional form backend (Formspree, Basin and similar) for the "Make it yours" and "Take down" forms. Without it, the forms open a `mailto:` link. |

## Daily workflow

```bash
npm run rv -- run "plumbers in Tulsa, OK" --limit 40   # discover, audit, build, draft
open out/review.html                                   # check every preview and message
npm run rv -- approve joes-plumbing-tulsa-90c3 ...     # mark the good ones
npm run rv -- submit joes-plumbing-tulsa-90c3          # dry run: fills the form, saves a screenshot
npm run rv -- submit-approved --send                   # submit approved web forms (rate-limited)
npm run rv -- shots                                    # preview screenshots to attach to FB/IG DMs
npm run deploy                                         # push dist/ to ringveil.com
```

Already have leads from a Google Maps scraper (gosom/google-maps-scraper,
omkarcloud, Apify, Outscraper)? Run `npm run rv -- import leads.csv`. Common
column names are detected automatically.

Run `npm run rv -- help` for every command, including `mark`, `optout` and `list`.

### What counts as a prospect

`audit` sorts every lead into one of five verdicts:

- `no_site`
- `social_only` (the Google listing points to Facebook, Yelp or similar)
- `broken`
- `outdated`
- `ok`

For real sites it adds points to an outdated score for issues like these:

- no HTTPS
- no mobile viewport
- a stale copyright year
- ancient jQuery, `<font>` or `<center>` tags, or Flash
- slow load
- no tap-to-call link

Anything scoring at or above `OUTDATED_THRESHOLD` (default 40) qualifies. Sites
scoring `ok` are skipped.

### What gets built

Each concept is a single responsive page in `dist/p/<slug>/` with these sections:

- hero with tap-to-call
- Google rating bar
- services
- about
- "why us"
- real Google reviews
- FAQ
- hours, map and contact
- LocalBusiness schema
- a sticky call button on mobile

Images come from the business's own site first, then Google Places photos with
the required attribution. Claude is told to use **only** facts in the data:
no invented prices, licenses or years in business.

## Hosting on ringveil.com (Cloudflare Pages)

1. Create a free Cloudflare account and add `ringveil.com` (point your registrar's nameservers at Cloudflare).
2. Run `npx wrangler login`, then `npm run deploy`. The first run creates the `ringveil` Pages project.
3. In Pages, open **Custom domains** and add `ringveil.com` and `www.ringveil.com`.

`dist/` also contains the public pages a curious owner will land on: the home
page, `/claim/`, `/optout/` and a 404 page. `dist/_headers` and `robots.txt` keep
every `/p/*` preview out of search engines. Netlify works the same way:
`netlify deploy --dir dist --prod`.

## Guardrails (keep these on)

These protect your domain, your Facebook and Instagram accounts, and the pitch itself.

- **A human approves every send.** `submit --send` refuses any lead that isn't `approved`.
- **CAPTCHAs are never bypassed.** Those forms are flagged for you to send by hand.
- **Facebook and Instagram are manual on purpose.** Automated DMs break Meta's terms and get accounts restricted fast. The review queue gives you copy buttons, profile links and a screenshot to attach. Sending takes about 20 seconds per lead.
- **Every preview is labeled.** A ribbon reads "Website concept · made by RingVeil · not the official site", with **Make it yours** and **Take down** buttons. Previews are `noindex`, so they never compete with or impersonate the real business in Google.
- **Opt-outs are permanent.** `optout <slug|domain|email|phone>` deletes the preview and adds the business to `data/suppression.json`. Every later command checks that list. Redeploy after an opt-out.
- **Sending is paced.** `submit-approved` sends at most `MAX_SENDS_PER_RUN` per run, with a 20–60 second gap between sends.
- **One touch only.** The messages promise no follow-ups, so don't send any.
- **Check your local rules.** If you also email leads, follow CAN-SPAM in the US or your local equivalent. The email draft already includes an opt-out line.

## Files

```
src/cli.js            commands
src/lib/discover.js   Google Places (New) search + CSV import
src/lib/audit.js      site scoring + fact extraction (emails, socials, contact form, images)
src/lib/copy.js       Claude copywriting (structured JSON) + template fallback
src/lib/render.js     the concept-site template (8 palettes)
src/lib/build.js      assembles dist/p/<slug>/ with images
src/lib/outreach.js   message drafts + out/review.html dashboard
src/lib/submit.js     Playwright form filler (dry run by default) + preview screenshots
src/lib/sitepages.js  ringveil.com home / claim / optout pages
data/leads.json       your pipeline (gitignored)
```

`npm test` runs the pipeline offline against a fake outdated site.
