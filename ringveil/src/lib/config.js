export const config = {
  placesKey: process.env.GOOGLE_PLACES_API_KEY || "",
  hasClaude: Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  senderName: process.env.SENDER_NAME || "The RingVeil team",
  senderEmail: process.env.SENDER_EMAIL || "hello@ringveil.com",
  senderPhone: process.env.SENDER_PHONE || "",
  studio: process.env.STUDIO_NAME || "RingVeil",
  baseUrl: (process.env.BASE_URL || "https://ringveil.com").replace(/\/$/, ""),
  claimEndpoint: process.env.CLAIM_FORM_ENDPOINT || "",
  maxSends: Number(process.env.MAX_SENDS_PER_RUN || 10),
  threshold: Number(process.env.OUTDATED_THRESHOLD || 40),
  chromiumPath: process.env.PW_CHROMIUM_PATH || "",
  userAgent: "Mozilla/5.0 (compatible; RingVeilSiteAudit/0.1; +https://ringveil.com/about)",
};

export const previewUrl = (slug) => `${config.baseUrl}/p/${slug}/`;
