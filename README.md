<div align="center">
  <img src="public/icon.svg" width="88" alt="" />
  <h1>KharchaPaani</h1>
  <p><strong>A private, offline expense tracker for how India actually spends.</strong><br />
  UPI, cash, cards, EMIs and udhaar in one place, with automatic bank SMS capture.</p>

[![CI](https://github.com/vivekx01/kharchapaani/actions/workflows/ci.yml/badge.svg)](https://github.com/vivekx01/kharchapaani/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/vivekx01/kharchapaani?include_prereleases&label=release)](https://github.com/vivekx01/kharchapaani/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-4EE87C)](LICENSE)

  <p><a href="https://github.com/vivekx01/kharchapaani/releases/latest/download/KharchaPaani.apk"><img src="https://img.shields.io/badge/Download_latest_APK-4EE87C?style=for-the-badge&logo=android&logoColor=black" height="44" alt="Download the latest APK" /></a></p>
</div>

<p align="center">
  <img src="docs/screenshots/home.png" width="24%" alt="Home screen with total balance and Safe to Spend" />
  <img src="docs/screenshots/wrapped.png" width="24%" alt="A card with the week's level, top category and spending, ready to share" />
  <img src="docs/screenshots/gullak.png" width="24%" alt="Gullak with daily quests, the impulse shield and savings goals" />
  <img src="docs/screenshots/tactile.png" width="24%" alt="Home screen in the orange Tactile theme" />
</p>

> [!IMPORTANT]
> **Is Android blocking the app?** This is common for apps outside the Play Store that ask for SMS. The guide has the steps for both cases:
>
> - [**Play Protect blocks the install →**](docs/install.md#1-play-protect-blocks-the-install)
> - [**SMS access is denied →**](docs/install.md#2-sms-access-is-denied)

> [!WARNING]
> **Early release.** Tested mainly on an Android emulator, with little use on real phones so far. Export a backup regularly.

## Features

- **Safe to Spend:** what is left after card dues, unpaid bills and EMIs, udhaar you owe and savings goals, with a daily figure until payday.
- **Quick entry:** type `Swiggy 340`, `chai 30 cash` or `Dinner 2400 split 4`.
- **Bank SMS capture (optional):** adds transactions as messages arrive, even while the app is closed. Anything unclear waits for your review.
- **Statement import:** reads CSV statements and skips what you already have.
- **EMIs:** progress, end dates and a six month forecast.
- **Bills:** monthly or one-time, with due dates and one-tap payment, without counting a bank SMS for the same payment twice.
- **Udhaar:** split a bill, or track what you lent and borrowed, and settle without inflating your income. Send a friendly nudge to whoever is late.
- **Gullak:** savings goals, no-spend streak, a SIP estimator, and a 24-hour shield against impulse buys.
- **Levels and Wrapped:** earn XP for good habits, and share a picture of your week.
- **Cards, wallets and cash:** paying a card bill never counts as spending twice.
- **Undo:** one tap takes back a change.
- **Your style:** AMOLED Glass or Tactile with four LED colours, and five slang packs from Marathi to plain English.

## Privacy

Your data stays on your phone. There is no account, no analytics and no server. The app uses the internet for **one thing only**: asking GitHub for its latest version number, once a day. Nothing about you is sent, and you can turn it off in Settings. Details are in [PRIVACY.md](PRIVACY.md).

## Install

You need Android 8.0 or newer.

1. [Download the latest APK](https://github.com/vivekx01/kharchapaani/releases/latest/download/KharchaPaani.apk) on your phone. Older versions are in [Releases](https://github.com/vivekx01/kharchapaani/releases).
2. Open it and allow your browser or file manager to install apps when asked.
3. Optional: turn on **Settings → Bank SMS → Add transactions automatically**.

The [**install guide**](docs/install.md) covers each step and what to do if Android blocks one. The app also works without SMS access.

### Updates

The app looks for a new version once a day and shows a **Download** button on the home screen. You can also tap **Settings → Check now**. Install the new version over the old one to [keep your data](docs/install.md#updating).

<details>
<summary><strong>Verify a download</strong></summary>

```sh
sha256sum -c KharchaPaani-x.y.z.apk.sha256
gh attestation verify KharchaPaani-x.y.z.apk --repo vivekx01/kharchapaani
```

The second command proves that GitHub built the file from this repository.

</details>

## Limits of SMS capture

Common formats from HDFC, SBI, ICICI and Axis style messages are covered by tests, but banks change their wording. Some banks send no SMS for small UPI payments, and messages sent over RCS cannot be read. If one is missed, [report the format](https://github.com/vivekx01/kharchapaani/issues/new?template=sms.yml) with your details removed.

## Development

You need [Node.js](https://nodejs.org) 24 or newer. The app runs in a browser, so Android tools are optional.

```sh
git clone https://github.com/vivekx01/kharchapaani.git
cd kharchapaani
npm install
npm run dev      # http://localhost:5173
npm run check    # formatting, lint, types and tests
```

To build an APK, install JDK 21 and the Android SDK, then:

```sh
npm run android:sync
cd android && ./gradlew assembleDebug
```

Or push a branch and download the APK from the CI run.

The app is TypeScript in a [Capacitor](https://capacitorjs.com) shell, with a small Kotlin plugin for SQLite and SMS. [docs/architecture.md](docs/architecture.md) explains how it fits together.

## Contributing

Bug reports, SMS formats and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Vivek Shukla. Bundled fonts and libraries keep their [own licences](public/licenses.txt). Not affiliated with any bank. Bank names belong to their owners.
