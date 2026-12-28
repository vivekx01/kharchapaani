# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0] - 2026-12-28

Levels, a weekly Wrapped to share, and help with impulse buys.

**Updating:** in 0.2.0, tap **Settings → Check now**, or wait for the banner on the home screen. Coming from 0.1.0? Download `KharchaPaani-0.3.0.apk` and install it over your current version. Do not uninstall first, because that deletes your data. New here? See the [install guide](https://github.com/vivekx01/kharchapaani/blob/main/docs/install.md).

> **Early release.** Tested mainly on an Android emulator, with little use on real phones so far. Export a backup before updating.

### Added

- **Levels:** earn XP for logging entries, paying bills and EMIs, settling udhaar and saving, through 100 levels. If you are updating, you start with XP for what you already logged.
- **Wrapped:** a card with your last seven days, to save or share as a picture.
- **Daily quests:** No-Swiggy Day, Zero Udhaar Week and Gullak Drop.
- **24h Impulse Shield:** hold something you want to buy for a day. Skip it, and its price goes to your first goal, up to what is safe to spend.
- **Moods:** tag an expense as worth it, regret or essential, and see what you regretted this cycle.
- **Nudge:** send a reminder in your slang pack to someone who owes you, through any app on your phone.
- **Streak freeze:** once a month, keep your no-spend streak after a day you spent.
- A suggestion to save ₹2,000 first in the days after payday, if you have a goal.
- One-time bills, and a calendar to choose a bill's due date.
- Undo for this month's EMI payment, your own payment methods for EMIs, and a trophy shelf for finished ones.
- Soft, Crisp and Loud sound levels in the Tactile theme.

### Changed

- Banks & Cards has a new layout.
- The EMI chart starts with what is left to pay this month, instead of next month.
- The SIP estimator has quick amounts, and shows what you invest and the estimated gain separately.
- The Tactile theme uses your LED colour where some green was left.

### Fixed

- A new monthly bill is no longer shown as overdue when its first due date is next month.

### Known issues

- Android showed "isn't responding" once during emulator testing of 0.1.0, and the app then recovered. The cause is not confirmed. If you see it, please report your phone model and what you were doing.
- Backups made with 0.3.0 cannot be restored in older versions.
- SMS capture recognises common bank formats, but not every bank or wording.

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

[Unreleased]: https://github.com/vivekx01/kharchapaani/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/vivekx01/kharchapaani/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/vivekx01/kharchapaani/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/vivekx01/kharchapaani/releases/tag/v0.1.0
