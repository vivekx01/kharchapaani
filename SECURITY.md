# Security

## Reporting a problem

Please report security problems [privately on GitHub](https://github.com/vivekx01/kharchapaani/security/advisories/new), not in a public issue. Include steps to reproduce, and leave out real financial data. This is a volunteer project, but reports about user data come first.

Only the latest release receives fixes.

## How data is protected

- The internet is used only by `UpdateCheck.kt`, which asks GitHub for the latest version number over HTTPS. The web view that draws the app is blocked from loading anything from a network, and the emulator test checks this.
- `scripts/check-apk.sh` fails the build if the permission list changes.
- The app never installs an update itself. Android accepts one only if it is signed with the same key.
- Data is in the app's private storage. Android cloud backup and device transfer are turned off.
- Only Android itself can deliver messages to the SMS receiver. OTPs and messages from non-bank senders are dropped without being stored.
- All text shown on screen is escaped by default, and a content security policy blocks injected scripts.
- Releases are built by GitHub Actions from a tagged commit, signed, and published with a checksum and build attestation.

## What is not protected

- The database is not separately encrypted. It relies on Android's storage encryption and your screen lock.
- Exported backups are plain, readable files. Store them somewhere private.
- There is no app lock yet.
