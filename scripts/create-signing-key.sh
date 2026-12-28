#!/usr/bin/env bash
# Creates the release signing key and stores it in this repository's GitHub
# Actions secrets. Run it once, yourself: the password is never shown or saved.
set -euo pipefail

repo="${1:-vivekx01/kharchapaani}"
dir="$HOME/KharchaPaani-signing-key"
key="$dir/kharchapaani-release.p12"

if [[ -e "$key" ]]; then
  echo "A key already exists at $key. Nothing was changed."
  exit 1
fi
command -v gh >/dev/null || { echo "The GitHub CLI (gh) is needed."; exit 1; }
if gh secret list --repo "$repo" | grep -q '^KEYSTORE_BASE64'; then
  echo "$repo already has a signing key. Replacing it would break updates, so nothing was changed."
  exit 1
fi

# Asks in the terminal, or in a macOS dialog when there is no terminal.
ask() {
  if [[ -t 0 ]]; then
    local answer
    read -rsp "$1: " answer
    echo >&2
    printf '%s' "$answer"
  else
    osascript - "$1" <<'APPLESCRIPT'
on run argv
  set reply to display dialog (item 1 of argv) default answer "" with title "KharchaPaani signing key" with hidden answer
  return text returned of reply
end run
APPLESCRIPT
  fi
}

KEY_PASSWORD="$(ask "Choose a signing password (12 or more characters). Save it in your password manager")"
[[ ${#KEY_PASSWORD} -ge 12 ]] || { echo "Too short. Nothing was created."; exit 1; }
again="$(ask "Type the same password again")"
[[ "$KEY_PASSWORD" == "$again" ]] || { echo "Those do not match. Nothing was created."; exit 1; }
export KEY_PASSWORD

umask 077
mkdir -p "$dir"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Android needs one key for the app's whole life, so it lasts 30 years.
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -nodes \
  -keyout "$work/key.pem" -out "$work/cert.pem" -subj "/CN=KharchaPaani" 2>/dev/null
openssl pkcs12 -export -name kharchapaani -inkey "$work/key.pem" -in "$work/cert.pem" \
  -out "$key" -passout env:KEY_PASSWORD

base64 < "$key" | gh secret set KEYSTORE_BASE64 --repo "$repo"
printf '%s' "$KEY_PASSWORD" | gh secret set KEYSTORE_PASSWORD --repo "$repo"

echo
echo "Done. Certificate fingerprint (safe to share):"
openssl x509 -in "$work/cert.pem" -noout -fingerprint -sha256
echo
echo "BACK UP NOW: $key"
echo "Keep a copy of that file and its password somewhere safe, such as a password"
echo "manager. Without both, new versions cannot update an installed app."
