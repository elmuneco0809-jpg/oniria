#!/usr/bin/env bash
# Downloads the open Piper models behind the public voice packs (MATEO, ELENA)
# and verifies them against pinned SHA-256 hashes. Used by the GitHub Pages
# workflow; also works locally.
#   bash tools/fetch-voice-models.sh [dest-dir] [--all]   (default: .voice-src)
#   --all also fetches VALENTINA (es_AR daniela high, 114 MB model; not published on the site).
# Source: github.com/k2-fsa/sherpa-onnx releases, tag "tts-models" (mirror of rhasspy/piper-voices).
set -euo pipefail

DEST=".voice-src"; ALL=0
for arg in "$@"; do
  case "$arg" in
    --all) ALL=1 ;;
    *) DEST="$arg" ;;
  esac
done
RELEASE="https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models"
mkdir -p "$DEST"

fetch() {
  local dir="$1" voice="$2"
  if [ -f "$DEST/$dir/$voice.onnx" ] && [ -f "$DEST/$dir/$voice.onnx.json" ] && [ -f "$DEST/$dir/MODEL_CARD" ]; then
    echo "· $dir ya está en $DEST"
    return
  fi
  echo "↓ $dir"
  curl -fsSL --retry 4 --retry-delay 5 "$RELEASE/$dir.tar.bz2" \
    | tar -xjf - -C "$DEST" "$dir/$voice.onnx" "$dir/$voice.onnx.json" "$dir/MODEL_CARD"
}

fetch vits-piper-es_MX-ald-medium es_MX-ald-medium
fetch vits-piper-es_MX-claude-high es_MX-claude-high
[ "$ALL" = 1 ] && fetch vits-piper-es_AR-daniela-high es_AR-daniela-high

cd "$DEST"
{
cat <<'EOF'
b8198f4e0495029a686db2f7a7cb70bd4b3d6fe4300e3ee743d8a82602194389  vits-piper-es_MX-ald-medium/es_MX-ald-medium.onnx
5a71498158e04afc8099bfd019c7e87c68eb9d042505a2b1a87e5c1ac2b1a61d  vits-piper-es_MX-ald-medium/es_MX-ald-medium.onnx.json
1f0694ceb3f1e78c1e2ee0e2d5da40f19f965bc638e1b4fb4fca9bdca420d713  vits-piper-es_MX-ald-medium/MODEL_CARD
6b7a54f5fcc8c9ce3788cd308a26cfa429ad025cdff4a7a6c34d025d0d229341  vits-piper-es_MX-claude-high/es_MX-claude-high.onnx
1afc81f703c0e4cb3b4d7c0dca096b8b54a98806807f0170cf5eb5557723c12d  vits-piper-es_MX-claude-high/es_MX-claude-high.onnx.json
f03da57c1e945f6d709b01e7699d26018e145570139de52ac7569aaa8962a174  vits-piper-es_MX-claude-high/MODEL_CARD
EOF
[ "$ALL" = 1 ] && cat <<'EOF'
a9606e518795605fedc1d424154ddde1550eeee9df97786cb3efba3dabe971e7  vits-piper-es_AR-daniela-high/es_AR-daniela-high.onnx
aedbf69647e1d754c62ecf8e0366ca5f16af3e768e3c6b5329af6eb6bde3852b  vits-piper-es_AR-daniela-high/es_AR-daniela-high.onnx.json
e43e3cb376f4460ad039b534be588eaa8be76f7266ea89ba52403233d9f918ab  vits-piper-es_AR-daniela-high/MODEL_CARD
EOF
true
} | sha256sum -c -
