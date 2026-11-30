# Tide on the web

Cloudflare Worker + Durable Objects. Every file is at the top level (no folders) so GitHub's "Upload files" works.

Cloudflare settings: build command `sh build.sh`, deploy command `npx wrangler deploy`. Secret: `YT_KEY` (YouTube Data API v3 key, "public data" API key).

- Search: Apple's catalogue, then Deezer, then YouTube search as a last resort. Errors name the cause.
- Playing: YouTube's embedded player; the video lookup runs once per song and is remembered.
- Listen along: press the people icon in the player bar and send the link.
- Themes: pick Pocket or Nothing in Settings.
