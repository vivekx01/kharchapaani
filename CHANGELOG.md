# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-28

First public release.

**Install:** download `KharchaPaani-0.1.0.apk` on your phone and open it. If Android blocks it:

- [Play Protect blocks the install](https://github.com/vivekx01/kharchapaani/blob/main/docs/install.md#1-play-protect-blocks-the-install)
- [SMS access is denied](https://github.com/vivekx01/kharchapaani/blob/main/docs/install.md#2-sms-access-is-denied)

> **Early release.** Tested mainly on an Android emulator, with little use on real phones so far. Export a backup regularly.

### Added

- Home screen with total balance, Safe to Spend, pending udhaar and recent transactions.
- Quick entry such as `Swiggy 340`, `chai 30 cash` and `Dinner 2400 split 4`.
- Optional capture of bank SMS, including while the app is closed, with a review list for anything unclear.
- Import of the last 30 days of bank SMS, pasted messages, and CSV statements.
- Savings accounts, credit cards, wallets and cash, with transfers and card bill payments.
- EMI tracking with end dates, a six month forecast and a calculator.
- Backup export and restore, including backups from the original web prototype.
- AMOLED Glass and Tactile themes.

### Security

- Release builds have no internet permission, and cloud backup of app data is off.

### Known issues

- Android showed "isn't responding" once during emulator testing, and the app then recovered. The cause is not confirmed. If you see it, please report your phone model and what you were doing.
- SMS capture recognises common bank formats, but not every bank or wording.

[Unreleased]: https://github.com/vivekx01/kharchapaani/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/vivekx01/kharchapaani/releases/tag/v0.1.0
