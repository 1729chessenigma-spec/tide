#!/bin/sh
# Everything in this folder is flat. public/ = the Tide app files + the website bridge, minus server files and notes.
cd "$(dirname "$0")" || exit 1
rm -rf public && mkdir -p public
for f in *; do
  case "$f" in
    *.woff2|jsmediatags.min.js|public|node_modules|worker.js|share-worker.js|share.toml|wrangler.toml|package.json|package-lock.json|build.sh|*.md|dev.js|*.test.js|.*) ;;
    *) [ -f "$f" ] && cp "$f" public/ ;;
  esac
done
mkdir -p public/fonts public/vendor
cp ./*.woff2 public/fonts/
cp jsmediatags.min.js public/vendor/
python3 - <<'PY'
import re
h = open('public/index.html').read()
h = h.replace('<script src="dev.js"></script>', '<script src="webnative.js"></script>')
# styles: the website's own, the Apple/Swift looks, the shared layout fixes and the song-link dialog
extra_css = ['site.css', 'fixes.css', 'apple.css', 'swift.css', 'share.css']
for c in extra_css:
    if 'href="%s"' % c not in h:
        h = h.replace('</head>', '<link rel="stylesheet" href="%s">\n</head>' % c, 1)
# the home page's own card in Discord, search and phones, and its icons
meta = '''<meta name="description" content="Tide: a music player for the web. Search any song, play it, read synced lyrics, listen along with friends, and share a link to any song.">
<meta name="theme-color" content="#070707"><meta name="color-scheme" content="dark">
<meta property="og:site_name" content="Tide"><meta property="og:type" content="website"><meta property="og:title" content="Tide"><meta property="og:description" content="Search any song, play it, read synced lyrics and listen along with friends.">
<meta name="twitter:card" content="summary"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Tide">
<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/manifest.webmanifest">
'''
h = h.replace('</title>', '</title>\n' + meta, 1)
# scripts: translated titles and the Recommended shelves go in before safe.js; the rest at the end
before = ['titles.js', 'discover.js']
tag = lambda f: '<script src="%s"></script>' % f
for f in before:
    if tag(f) not in h:
        h = h.replace(tag('safe.js'), tag(f) + '\n' + tag('safe.js'), 1) if tag('safe.js') in h else h.replace('</body>', tag(f) + '\n</body>', 1)
after = ['hires.js', 'onacc.js', 'coveredit.js', 'swift.js', 'site-fixes.js', 'listen.js', 'share.js', 'sync.js']
for f in after:
    if tag(f) not in h:
        h = h.replace('</body>', tag(f) + '\n</body>', 1)
h = h.replace('<body>', '<body>\n<noscript><p style="font:16px system-ui;padding:40px;color:#ddd">Tide needs JavaScript to play music.</p></noscript>', 1)
open('public/index.html', 'w').write(h)
PY
cat > public/manifest.webmanifest <<'JSON'
{ "name": "Tide", "short_name": "Tide", "description": "Search, play and share any song.", "start_url": "/", "scope": "/", "display": "standalone",
  "background_color": "#070707", "theme_color": "#070707", "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/apple-touch-icon.png", "sizes": "180x180", "type": "image/png" } ] }
JSON
printf 'User-agent: *\nAllow: /\nDisallow: /api/\n' > public/robots.txt
echo built; ls public | wc -l
