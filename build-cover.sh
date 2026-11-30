#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh build.sh
# Add the hook only to the generated website.
python3 - <<'PY'
from pathlib import Path
page = Path("public/index.html")
html = page.read_text()
if html.count("</body>") != 1:
    raise SystemExit("Expected one closing body tag in the generated page.")
page.write_text(html.replace("</body>", '<script src="cover-box.js"></script>\n</body>'))
PY
rm -f public/build-cover.sh
