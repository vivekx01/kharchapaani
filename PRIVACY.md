# Privacy

KharchaPaani collects nothing. There is no account, server, analytics or advertising.

## Where your data is

Everything you enter is stored in the app's private storage on your phone. Release builds do not have Android's internet permission, so the app cannot send data anywhere. Uninstalling the app deletes its data.

Data leaves the app only when you export a backup and choose where to share it. That file is not encrypted.

## Permissions

| Permission  | Used for                                      | When it is asked                    |
| ----------- | --------------------------------------------- | ----------------------------------- |
| Receive SMS | Adding transactions from new bank messages    | When you turn on automatic capture  |
| Read SMS    | Importing bank messages from the last 30 days | When you tap the import button      |
| Vibrate     | Haptic feedback in the Tactile theme          | Never. Android grants it on install |

Both SMS permissions are optional.

## What happens to a message

1. The app checks the sender and wording on your phone. OTPs, personal messages and anything not from a known bank sender are dropped and never stored.
2. Bank transactions wait in private storage until the app next opens.
3. Clear ones become transactions and the message text is deleted. The app keeps the shop name, amount, date, account and bank reference, plus a short fingerprint to avoid adding it twice.
4. Unclear ones keep their text until you add or ignore them.

You can turn capture off in Settings at any time.

Questions? [Open an issue](https://github.com/vivekx01/kharchapaani/issues), without including personal details.
