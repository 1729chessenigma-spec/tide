# Tide website update: song links, favicon, room access for the app, UI fixes

Upload these 10 files to the repo root (no folders). Same-named files are replaced; nothing else is touched:
share-worker.js, share.toml, share.js, share.css, fixes.css, site-fixes.js, favicon.ico, favicon-32.png, apple-touch-icon.png, SHARE.md

Cloudflare (Workers & Pages -> tide -> Settings -> Builds), set once:
  Deploy command:  npx wrangler deploy -c share.toml     (build command stays `sh build.sh`)
Then retry the deployment. To undo everything: put the deploy command back to `npx wrangler deploy`.

New since the last upload
- share-worker.js: lets the Mac app create and join listen-along rooms on this site.
- fixes.css: Up next chip no longer spills over the bar icons; song durations line up; phone list header and card play
  buttons; Listen along dialogs centred; settings rows no longer run off a phone.
- site-fixes.js: removes the "Send ads straight to their end" switch (it does nothing on the website) and the
  "out of sight" / "no ads in the way" wording, which wasn't true here.
