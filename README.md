<div align="center">
  <img src="public/icon.svg" width="88" alt="" />
  <h1>KharchaPaani</h1>
  <p><strong>A private, offline expense tracker for how India actually spends.</strong><br />
  UPI, cash, cards, EMIs and udhaar in one place, with automatic bank SMS capture.</p>

[![CI](https://github.com/vivekx01/kharchapaani/actions/workflows/ci.yml/badge.svg)](https://github.com/vivekx01/kharchapaani/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/vivekx01/kharchapaani?include_prereleases&label=release)](https://github.com/vivekx01/kharchapaani/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-4EE87C)](LICENSE)
</div>

<p align="center">
  <img src="docs/screenshots/home.png" width="24%" alt="Home screen with total balance and Safe to Spend" />
  <img src="docs/screenshots/expenses.png" width="24%" alt="Expenses with quick entry and search" />
  <img src="docs/screenshots/emis.png" width="24%" alt="EMI tracker with a six month forecast" />
  <img src="docs/screenshots/tactile.png" width="24%" alt="Home screen in the orange Tactile theme" />
</p>

> [!WARNING]
> **Early release.** Tested on an Android emulator, but not yet widely on real phones. Export a backup regularly.

## Features

- **Safe to Spend:** what is left until payday, after spending and unpaid EMIs, with a daily figure.
- **Quick entry:** type `Swiggy 340`, `chai 30 cash` or `Dinner 2400 split 4`.
- **Bank SMS capture (optional):** adds transactions as messages arrive, even while the app is closed. Anything unclear waits for your review.
- **Statement import:** reads CSV statements and skips what you already have.
- **EMIs:** progress, end dates and a six month forecast.
- **Udhaar:** split a bill, see who owes you, and settle without inflating your income.
- **Cards, wallets and cash:** paying a card bill never counts as spending twice.
- **Two themes:** AMOLED Glass and Tactile.

## Privacy

Your data stays on your phone. There is no account, no analytics and no server. Release builds **do not have Android's internet permission**, so the app cannot send your data anywhere, and every build checks this automatically. Details are in [PRIVACY.md](PRIVACY.md).

## Install

You need Android 8.0 or newer.

1. Download the `.apk` from [Releases](https://github.com/vivekx01/kharchapaani/releases).
2. Open it and allow your browser or file manager to install apps when asked.

The app works fully without SMS access. If you want automatic capture, turn it on in **Settings → Bank SMS**.

<details>
<summary><strong>SMS access is blocked, or Play Protect stops the install</strong></summary>

Android is careful with apps from outside the Play Store that ask for SMS.

- **"Restricted setting":** open Android Settings → Apps → KharchaPaani → ⋮ → **Allow restricted settings**, then turn capture on again.
- **Play Protect blocks the install:** install from a computer with [adb](https://developer.android.com/tools/adb): `adb install KharchaPaani-x.y.z.apk`. You do not need to turn Play Protect off.

</details>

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

[MIT](LICENSE) © Vivek Shukla. Not affiliated with any bank. Bank names belong to their owners.
