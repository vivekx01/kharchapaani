# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-28

A new look, and planning tools for bills, udhaar and savings.

**Updating:** install `KharchaPaani-0.2.0.apk` over your current version. Do not uninstall first, because that deletes your data. New here? See the [install guide](https://github.com/vivekx01/kharchapaani/blob/main/docs/install.md).

> **Early release.** Tested mainly on an Android emulator, with little use on real phones so far. Export a backup before updating.

### Added

- **Bills:** monthly bills with due dates. Marking one paid links the bank SMS entry if there is one, so it is not counted twice.
- **Udhaar:** track money you lent or borrowed, next to split bills, and choose whether settling it changes a balance.
- **Gullak:** savings goals, savings rate, no-spend streak, a SIP estimator and saving tips.
- **Undo** after adding, changing or deleting something.
- Slang packs: Hinglish, Marathi, Bambaiyya, Full Desi and Clean Pro.
- Sums in the amount field, such as `120+45×2`, with a keypad in the Tactile theme.
- Orange, Amber, Mint and Cyan LED colours, and new sounds, for the Tactile theme.
- A short tour, which you can replay from Settings.
- **Update check:** the app looks for a new version once a day and offers the download. You can turn this off, or check yourself, in Settings.

### Changed

- **Safe to Spend works differently, so your figure will change.** It is now the money in your accounts, less card dues, unpaid bills and EMIs, udhaar you owe and Gullak savings. Before, it was this cycle's income less spending and unpaid EMIs.
- **The app now has Android's internet permission, used only for the update check.** It asks GitHub for the latest version number and sends nothing about you. Your data still stays on your phone. See [PRIVACY.md](https://github.com/vivekx01/kharchapaani/blob/main/PRIVACY.md).
- Both themes are redrawn, with a floating tab bar. Background blur is gone, to keep scrolling smooth.

### Known issues

- Android showed "isn't responding" once during emulator testing of 0.1.0, and the app then recovered. The cause is not confirmed. If you see it, please report your phone model and what you were doing.
- Backups made with 0.2.0 cannot be restored in 0.1.0.
- SMS capture recognises common bank formats, but not every bank or wording.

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

[Unreleased]: https://github.com/vivekx01/kharchapaani/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/vivekx01/kharchapaani/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/vivekx01/kharchapaani/releases/tag/v0.1.0
