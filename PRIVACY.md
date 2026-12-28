# Privacy

KharchaPaani collects nothing. There is no account, server, analytics or advertising.

## Where your data is

Everything you enter is stored in the app's private storage on your phone. None of it is sent anywhere. Uninstalling the app deletes its data.

Data leaves the app only when you choose to share it:

- **Backups** go where you send them. The file is not encrypted.
- **Wrapped pictures** show your name, level, top category and spending for the week. **Save image** puts one in your phone's gallery, where other apps you allow to see photos can read it.
- **Nudges** contain the person's name and the amount, and go through the app you pick.

## Internet use

The app uses the internet for one thing: asking GitHub for the number of its latest release. It does this once a day when you open the app, and when you tap **Check now** in Settings. The request contains nothing about you, your phone model or your data. As with any website, GitHub sees your IP address and handles it under [its own privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

You can turn off the daily check in **Settings → Check for updates daily**. Downloads open in your browser.

## Permissions

| Permission  | Used for                                      | When it is asked                    |
| ----------- | --------------------------------------------- | ----------------------------------- |
| Receive SMS | Adding transactions from new bank messages    | When you turn on automatic capture  |
| Read SMS    | Importing bank messages from the last 30 days | When you tap the import button      |
| Internet    | Asking GitHub for the latest version number   | Never. Android grants it on install |
| Vibrate     | Haptic feedback in the Tactile theme          | Never. Android grants it on install |

Both SMS permissions are optional.

## What happens to a message

1. The app checks the sender and wording on your phone. OTPs, personal messages and anything not from a known bank sender are dropped and never stored.
2. Bank transactions wait in private storage until the app next opens.
3. Clear ones become transactions and the message text is deleted. The app keeps the shop name, amount, date, account and bank reference, plus a short fingerprint to avoid adding it twice.
4. Unclear ones keep their text until you add or ignore them.

You can turn capture off in Settings at any time.

Questions? [Open an issue](https://github.com/vivekx01/kharchapaani/issues), without including personal details.
