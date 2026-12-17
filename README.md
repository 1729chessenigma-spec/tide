# Tide on the web

Cloudflare Worker + Durable Objects. Every file is at the top level (no folders) so GitHub's "Upload files" works.

Cloudflare settings: build command `sh build.sh`, deploy command `npx wrangler deploy` (the older `npx wrangler deploy -c share.toml` still works too).
Secret: `YT_KEY` (YouTube Data API v3 key, "public data" API key).

- Search: Apple's catalogue and Deezer asked together, plus Wikipedia for nicknames ("sasageyo" finds "Shinzo wo Sasageyo!"), ranked by how many people play each song.
- Song links: every song has its own address, https://<site>/s/<artist-song>?t=<title>&a=<artist>. The address bar follows whatever is playing (copy it any time). Pasted in Discord, iMessage, Slack or X it shows a card; opening it loads Tide with a Play button for that song. A hand-made /s/sasageyo goes to the most-played match.
- Playing: YouTube's embedded player; the video lookup runs once per song and is remembered. Media keys and the phone lock screen work.
- Listen along: press the people icon in the player bar and send the link.
- Install on a phone: Share -> Add to Home Screen (it opens like an app).
- Themes: pick Pocket or Nothing in Settings.
- Download page: /get.html (Mac one-line install, Windows via a GitHub release).
