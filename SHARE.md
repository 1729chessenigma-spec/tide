# Song links + favicon (new files only)

Upload these files to the repo root. Nothing is removed or replaced:
share-worker.js, share.toml, share.js, share.css, favicon.ico, favicon-32.png, apple-touch-icon.png, SHARE.md

One setting changes in Cloudflare (Workers & Pages -> tide -> Settings -> Builds):
  Deploy command:  npx wrangler deploy -c share.toml
(Build command stays `sh build.sh`.) Save, then retry the deployment.
To undo everything: put the deploy command back to `npx wrangler deploy`.

What you get
- Every song has its own link: https://<your site>/s/<artist-song>?t=<title>&a=<artist>
  Pasted in Discord, iMessage, Slack or X it shows a card (cover, title, artist, album, year).
  Clicking it opens Tide with a "Play" card for that song.
- Share button next to the heart in the now-playing panel, and "Share song..." / "Copy song link" in every song's menu.
  On phones that opens the share sheet; on a computer without one it copies the link.
- The Tide logo as the browser-tab icon and the iPhone home-screen icon.
