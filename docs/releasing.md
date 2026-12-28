# Releasing

## One-time setup

Run `scripts/create-signing-key.sh` yourself. It creates the signing key in your home folder and saves it, with its password, to the repository's Actions secrets.

**Back up the key file and password.** Android accepts an update only if it is signed with the same key. If the key is lost, people must export their data, uninstall, and start again with a new app.

## Each release

1. Set the version: `npm version 0.2.0 --no-git-tag-version`.
2. In `CHANGELOG.md`, move the **Unreleased** entries under a heading for the version and date, and update the links at the bottom.
3. Commit as `chore: release 0.2.0`, push, and wait for CI to pass.
4. Tag it: `git tag -a v0.2.0 -m "KharchaPaani 0.2.0" && git push origin v0.2.0`.

The release workflow checks that the tag, version and changelog agree, then builds, signs and publishes the APK with its checksum. It also attaches a copy named `KharchaPaani.apk`, which the download button in the README always points to. Versions with a suffix, such as `0.2.0-beta.1`, are marked as pre-releases and the button skips them.

## Before 1.0

- [ ] Install, update and restore a backup on real phones
- [ ] SMS capture with the app open, closed, and after a restart
- [ ] Smooth scrolling on a low-cost phone, in both themes
- [ ] A week of daily use without a wrong balance
