#!/usr/bin/env bash
# Fails if a release APK asks for a permission that is not on the list below.
# Usage: scripts/check-apk.sh <apk>
set -euo pipefail

apk="$1"
app="io.github.vivekx01.kharchapaani"
tools="$(find "${ANDROID_HOME:?}/build-tools" -mindepth 1 -maxdepth 1 | sort -V | tail -1)"

expected="$(sort <<EOF
$app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
android.permission.INTERNET
android.permission.READ_SMS
android.permission.RECEIVE_SMS
android.permission.VIBRATE
EOF
)"
actual="$("$tools/aapt2" dump permissions "$apk" | sed -n "s/^uses-permission: name='\([^']*\)'.*/\1/p" | sort -u)"

echo "Permissions:"
echo "$actual"
diff <(echo "$expected") <(echo "$actual") || {
  echo "::error::The permission list changed. Update PRIVACY.md and this script if that is intended."
  exit 1
}
"$tools/aapt2" dump badging "$apk" | head -1
"$tools/apksigner" verify --print-certs "$apk" | grep -i 'SHA-256 digest' | head -1
