Upload to the GitHub repo, keeping these paths (replace when asked):
  worker.js, wrangler.toml, sync.js, build.sh   (repo root)
  public/sync.js, public/index.html             (public folder)
Cloudflare redeploys by itself. wrangler.toml adds a SYNC Durable Object (migration v2).
