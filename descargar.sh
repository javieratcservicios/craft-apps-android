#!/data/data/com.termux/files/usr/bin/bash
# Uso: descargar.sh <id> <versión>
# Baja el zip web oficial del release de github.com/storytold/<id>, verifica su SHA256
# contra SHA256SUMS.txt del mismo release y lo descomprime en web/<id>/x/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"; ID="$1"; VER="$2"
D="$ROOT/web/$ID"; rm -rf "$D"; mkdir -p "$D"; cd "$D"
base="https://github.com/storytold/$ID/releases/download/v$VER"
curl -fsSL -o SHA256SUMS.txt "$base/SHA256SUMS.txt"
zip=$(awk '{print $2}' SHA256SUMS.txt | tr -d '*' | command grep -E -- '-web-.*\.zip$' | head -1)
[ -n "$zip" ] || { echo "$ID $VER no publica versión web" >&2; exit 1; }
curl -fL --retry 3 -o "$zip" "$base/$zip"
(command grep -F " $zip" SHA256SUMS.txt || command grep -F "*$zip" SHA256SUMS.txt) | sed 's/\*//' | sha256sum -c -
mkdir x && unzip -q "$zip" -d x
echo "OK $ID $VER"
