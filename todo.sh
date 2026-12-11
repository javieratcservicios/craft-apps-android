#!/data/data/com.termux/files/usr/bin/bash
# Descarga, verifica y compila todas las apps de apps.txt. Los APK quedan en dist/.
set -euo pipefail
cd "$(dirname "$0")"
command grep -v '^#' apps.txt | while read -r id etiqueta ver; do
  [ -n "$id" ] || continue
  bash descargar.sh "$id" "$ver" && bash build.sh "$id" "$etiqueta" "$ver" | tail -1
done
