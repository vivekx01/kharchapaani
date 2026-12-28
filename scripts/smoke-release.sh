#!/usr/bin/env bash
# Confirms that a release APK, which is minified and has no internet
# permission, still starts and draws its first screen on the connected device.
set -euo pipefail

app="io.github.vivekx01.kharchapaani"
mkdir -p e2e-output
adb install -r "$1"
adb logcat -c
adb shell am start -W -n "$app/.MainActivity"

for _ in $(seq 1 30); do
  sleep 2
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
  if adb shell cat /sdcard/ui.xml | grep -q 'Get started\|Know where your'; then
    adb exec-out screencap -p > e2e-output/release-build.png
    echo "✓ release build starts without internet permission"
    exit 0
  fi
done

adb exec-out screencap -p > e2e-output/release-build-failed.png
adb logcat -d | grep -iE "AndroidRuntime|Capacitor|chromium" | tail -60
echo "::error::The release build did not draw its first screen"
exit 1
