#!/bin/sh
# Everything in this folder is flat. public/ = the Tide app files + the website bridge, minus server/config files.
cd "$(dirname "$0")" || exit 1
rm -rf public && mkdir -p public
for f in *; do
  case "$f" in
    *.woff2|jsmediatags.min.js|public|node_modules|worker.js|wrangler.toml|package.json|package-lock.json|build.sh|README.md|dev.js|*.test.js|.*) ;;
    *) [ -f "$f" ] && cp "$f" public/ ;;
  esac
done
mkdir -p public/fonts public/vendor
cp ./*.woff2 public/fonts/
cp jsmediatags.min.js public/vendor/
python3 - <<'PY'
h = open('public/index.html').read()
h = h.replace('<script src="dev.js"></script>', '<script src="webnative.js"></script>')
h = h.replace('<link rel="stylesheet" href="hardware.css">', '<link rel="stylesheet" href="hardware.css">\n<link rel="stylesheet" href="site.css">')
if 'site.css' not in h: h = h.replace('</head>', '<link rel="stylesheet" href="site.css">\n</head>')
h = h.replace('</body>', '<script src="listen.js"></script>\n</body>')
open('public/index.html', 'w').write(h)
PY
echo built; ls public | wc -l
