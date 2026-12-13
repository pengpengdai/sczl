#!/usr/bin/env bash
# Sync H5 game sources into WeChat / Douyin mini-game projects.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/game"

sync_one() {
  local dest="$1"
  mkdir -p "$dest"
  rsync -a --delete \
    --exclude '.DS_Store' \
    --exclude 'design/' \
    --exclude 'index.html' \
    --exclude 'package.json' \
    --exclude 'js/main.js' \
    --exclude 'js/test.js' \
    --exclude 'js/input.js' \
    --exclude 'js/ui.js' \
    --exclude 'css/' \
    "$SRC/assets/" "$dest/assets/"
  mkdir -p "$dest/js" "$dest/adapter"
  rsync -a \
    --exclude 'main.js' \
    --exclude 'test.js' \
    --exclude 'input.js' \
    --exclude 'ui.js' \
    "$SRC/js/" "$dest/js/"
  rsync -a "$SRC/adapter/" "$dest/adapter/"
  echo "synced -> $dest"
}

sync_one "$ROOT/minigame-wx"
sync_one "$ROOT/minigame-tt"
echo "done"
