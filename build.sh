#!/data/data/com.termux/files/usr/bin/bash
# Uso: build.sh <id> <Etiqueta> <version>
#   id = carpeta en web/ (filmcraft, wordcraft…). Paquete: $PREFIJO.<id sin guiones>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
ID="$1"; LABEL="$2"; VER="$3"
SHORT="${ID//-/}"; PKG="${PREFIJO:-local.craft}.$SHORT"; HOST="$SHORT.local"
JAR="$HOME/android-sdk/android-36/android.jar"
APP="$ROOT/apps/$ID"; OUT="$ROOT/dist"
IFS=. read -r a b c <<<"$VER"; CODE=$((a*10000 + b*100 + c))
rm -rf "$APP"; mkdir -p "$APP"/{assets,res/drawable,java/${PKG//.//},build/gen,build/classes,build/dex} "$OUT"
# Assets: versión web oficial intacta + adaptador
cp -a "$ROOT"/web/"$ID"/x/*/. "$APP/assets/"
cp "$ROOT/shell/shaders.js" "$ROOT/shell/craft.js" "$APP/assets/"
python3 -I - "$APP/assets/index.html" <<'PY'
import sys; p=sys.argv[1]; t=open(p,encoding='utf-8').read()
assert t.count('<head>')==1 and 'craft.js' not in t
t=t.replace('<head>','<head>\n<script src="/shaders.js"></script>\n<script src="/craft.js"></script>',1)
open(p,'w',encoding='utf-8').write(t)
PY
# Icono
python3 -I "$ROOT/shell/icon.py" "$LABEL" "$APP/res/drawable/icon.png"
sed -e "s/__PKG__/$PKG/" -e "s/__HOST__/$HOST/" "$ROOT/shell/MainActivity.java.tmpl" > "$APP/java/${PKG//.//}/MainActivity.java"
cat > "$APP/AndroidManifest.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$PKG">
 <uses-feature android:glEsVersion="0x00030000" android:required="true"/>
 <application android:label="$LABEL" android:icon="@drawable/icon" android:hardwareAccelerated="true" android:largeHeap="true" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.DeviceDefault.NoActionBar.Fullscreen">
  <activity android:name=".MainActivity" android:exported="true" android:screenOrientation="sensorLandscape" android:configChanges="orientation|screenSize|screenLayout|keyboardHidden|keyboard|navigation|smallestScreenSize" android:windowSoftInputMode="adjustResize">
   <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
  </activity>
 </application>
</manifest>
XML
cd "$APP"
aapt2 compile --dir res -o build/res.zip
aapt2 link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml -A assets --java build/gen \
  --min-sdk-version 30 --target-sdk-version 34 --version-code "$CODE" --version-name "$VER-tablet" --no-compress build/res.zip
mapfile -t sources < <(command find java build/gen -name '*.java')
javac -nowarn -source 11 -target 11 -classpath "$JAR" -d build/classes "${sources[@]}" 2>&1 | command grep -v '^warning\|^Note' || true
mapfile -t classes < <(command find build/classes -name '*.class')
d8 --lib "$JAR" --min-api 30 --output build/dex "${classes[@]}"
cp build/base.apk build/unsigned.apk
(cd build/dex && zip -q -u ../unsigned.apk classes*.dex)
zipalign -f -p 4 build/unsigned.apk build/aligned.apk 2>/dev/null || cp build/unsigned.apk build/aligned.apk
KS="$ROOT/shell/craft.keystore"
[ -f "$KS" ] || keytool -genkeypair -keystore "$KS" -storepass android -keypass android -alias key -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Craft Local' >/dev/null 2>&1
apksigner sign --ks "$KS" --ks-pass pass:android --key-pass pass:android --out "$OUT/$LABEL.apk" build/aligned.apk
apksigner verify "$OUT/$LABEL.apk"
rm -rf build "$APP/assets"   # el APK ya lleva todo; no duplicar cientos de MB
echo "OK $OUT/$LABEL.apk $(du -h "$OUT/$LABEL.apk" | cut -f1) $PKG $VER"
