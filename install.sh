#!/bin/sh
# Installs Tide on this Mac. Run it with the command on the Tide download page.
# Files fetched with curl are never marked "downloaded from the internet", so macOS doesn't show its
# unidentified-developer warning. Read this script before you run it; it only does what the comments say.
set -e
SITE="${1:-}"
[ -n "$SITE" ] || { echo "Usage: curl -fsSL <site>/install.sh | sh -s <site>"; exit 1; }
[ "$(uname -s)" = "Darwin" ] || { echo "Tide for Mac needs a Mac."; exit 1; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
echo "Downloading Tide…"
curl -fsSL "$SITE/Tide-Mac.zip" -o "$tmp/Tide.zip"
unzip -q "$tmp/Tide.zip" -d "$tmp"
[ -d "$tmp/Tide.app" ] || { echo "The download wasn't what I expected."; exit 1; }
# Quit a running Tide, then replace it (never copied over a running app).
osascript -e 'tell application id "app.tide.music" to quit' >/dev/null 2>&1 || true
sleep 1
DEST="/Applications"; [ -w "$DEST" ] || { DEST="$HOME/Applications"; mkdir -p "$DEST"; }
rm -rf "$DEST/Tide.app"
cp -R "$tmp/Tide.app" "$DEST/"
xattr -dr com.apple.quarantine "$DEST/Tide.app" >/dev/null 2>&1 || true
echo "Installed in $DEST. Opening Tide…"
open "$DEST/Tide.app"
