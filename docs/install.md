# Install and set up SMS capture

This guide covers installing KharchaPaani on Android 8.0 or newer, and the two places where Android may stop you:

1. [Play Protect blocks the install](#1-play-protect-blocks-the-install)
2. [SMS access is denied](#2-sms-access-is-denied)

Android is stricter with apps from outside the Play Store that ask for SMS, because scam apps use the same permission to steal OTPs. KharchaPaani asks for it only to read bank transactions. OTPs are discarded, and the app has no internet permission, so it cannot send your messages anywhere. You can also [use it without SMS access](#using-the-app-without-sms-access).

Menu names vary a little between phone brands.

## Install

1. On your phone, [download the latest APK](https://github.com/vivekx01/kharchapaani/releases/latest/download/KharchaPaani.apk). Only download it from this project's GitHub page.
2. Open the file. If Android asks, allow your browser or file manager to install apps.
3. Tap **Install**.

## 1. Play Protect blocks the install

You may see a message that the app was blocked because it can request access to sensitive data. Choose one of these options.

### Option A: on the phone

> [!IMPORTANT]
> Play Protect guards your phone against harmful apps. Turn it back on as soon as KharchaPaani is installed.

1. Open the **Play Store** and tap your **profile picture → Play Protect**.
2. Tap the **gear icon** at the top right.
3. Turn off **Scan apps with Play Protect**. If you are offered **Pause**, choose that.
4. Open the KharchaPaani `.apk` again and install it.
5. Return to the same screen and **turn scanning back on**.

**Samsung phones:** if the install is still blocked, turn off **Settings → Security and privacy → Auto Blocker**, install the app, then turn it back on.

**On a phone call?** Hang up first. Android can block these changes during a call. Never change these settings because a caller asked you to.

### Option B: from a computer

This way Play Protect can stay on.

1. Install [Android platform tools](https://developer.android.com/tools/releases/platform-tools) on the computer.
2. On the phone, open **Settings → About phone** and tap **Build number** seven times. Then turn on **USB debugging** in **Developer options**.
3. Connect the phone by USB and allow the connection when asked.
4. Run `adb install KharchaPaani.apk` in the folder with the downloaded file.
5. Turn **USB debugging** off again.

## 2. SMS access is denied

You may see "Restricted setting" or "App was denied access to SMS". Allow it for this one app:

1. In KharchaPaani, open **Settings → Bank SMS** and turn on **Add transactions automatically**. Close the message Android shows. The option in step 3 often appears only after this.
2. Open **Android Settings → Apps → KharchaPaani**, or long-press the app icon and tap **App info**.
3. Tap **⋮** at the top right, then **Allow restricted settings**, and confirm with your PIN or fingerprint.
4. On the same page, open **Permissions → SMS** and choose **Allow**.
5. Return to KharchaPaani and turn on **Add transactions automatically** again.

<p align="center">
  <img src="screenshots/settings.png" width="260" alt="KharchaPaani settings, with the Bank SMS switch labelled Add transactions automatically" />
</p>

**No "Allow restricted settings" option?** Repeat step 1, close the App info page and open it again. If **Permissions → SMS** already lets you choose **Allow**, you do not need that option.

## Check that it works

1. In **Bank Accounts**, make sure each account and card has its correct last digits. They are used to match messages.
2. In **Settings**, tap **Import the last 30 days of SMS** and compare a few entries with your bank app.
3. After your next payment, open the app. The transaction should be there, tagged **Auto**, or waiting for your review.

**Messages missed while the app is closed?** Some phones stop background apps, especially Xiaomi, Oppo, Vivo and Realme. Allow **Autostart** for KharchaPaani and set its battery use to **No restrictions**.

**A message was not recognised?** [Report the format](https://github.com/vivekx01/kharchapaani/issues/new?template=sms.yml) with your personal details replaced.

## Updating

KharchaPaani has no internet permission, so it cannot look for updates itself. There are two ways to get them:

- **By hand:** tap **Settings → Check for updates** to open the latest release in your browser (from version 0.2.0), or [download the latest APK](https://github.com/vivekx01/kharchapaani/releases/latest/download/KharchaPaani.apk).
- **With notifications:** install [Obtainium](https://github.com/ImranR98/Obtainium), tap **Add App** and enter `https://github.com/vivekx01/kharchapaani`. It checks for new releases and offers to install them.

Install the new version **over** the old one. Your data and SMS setting stay. Do not uninstall first, because that deletes your data. Exporting a backup before updating is still a good habit.

## Using the app without SMS access

Everything except automatic capture works without it. You can type expenses such as `Swiggy 340`, or open **Expenses → Smart Capture** to paste a bank message or import a CSV statement.
