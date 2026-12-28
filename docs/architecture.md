# Architecture

```
src/core/     Money logic and parsers. No screen or storage code.
src/store/    Saving and loading, and the bridge to Kotlin.
src/ui/       Pages, sheets, styles and sound.
android/      The Android shell, SQLite database and SMS receiver.
tests/        Unit and screen tests.
scripts/      Release checks and the emulator test.
```

`src/core` never imports from the other folders, so every rule about money can be tested without a phone or browser.

## Balances are calculated, never stored

An account stores an opening balance and the time it was taken. Its current balance is that figure plus every later transaction (`getBalances` in `ledger.ts`). Deleting or editing a transaction therefore always leaves the right balance, with nothing to undo.

The same idea applies elsewhere:

- **A settled split** is a split with a linked `settlement` transaction. Delete that and the split is pending again.
- **Paid instalments** are the EMI's starting count plus its linked payments.
- **A paid bill** is a bill with a linked expense in the current cycle, or at any time for a one-time bill. If a matching expense already exists, for example from an SMS, it is linked instead of adding another.
- **Udhaar** has linked `settlement` transactions when money moved. Deleting the repayment reopens it.
- **Gullak goals** are labels on money that stays in your accounts, so they change Safe to Spend but not balances.
- **A balance reported by the bank** is recorded as an `adjustment` for the difference, visible in the list.

Transactions dated before an account's opening balance appear in the list but do not change that balance.

## Safe to Spend

```
money in accounts, wallets and cash
  − credit card dues
  − bills and EMIs not yet paid this cycle
  − udhaar you owe
  − money set aside in Gullak goals
```

It never goes below zero. Money owed to you is not counted until it arrives. A cycle runs from payday to payday, and transfers, settlements and adjustments are neither income nor spending.

## Levels and quests

XP is the one running total that is stored, in `state.game`, because the actions that earn it are not all transactions. The rules are in `game.ts`. "No-Swiggy Day" and "Zero Udhaar Week" can only be judged once they are over, so `closeDay` awards them the next time the app opens. Undo restores the XP too.

## Drawing the screen

There is no UI framework. Each page is a function that returns markup from the `html` template tag, which escapes every value. A change edits `app.state`, then calls `commit()` to redraw and save. Buttons name their action with `data-act`, handled by one listener in `actions.ts`. Undo restores a copy of the state taken before the change, and is withdrawn at the next change.

## Storage

State is saved as JSON records in SQLite, one row for each account, transaction, EMI, bill, loan, goal and held item. `Store` compares the state with what was last written and sends only the differences, in one database transaction. In a browser it uses `localStorage` instead.

If loading fails, the app shows an error and saves nothing, so readable data is never overwritten.

## Updates

`UpdateCheck.kt` is the only code that uses the internet. It reads the latest version number from GitHub, and `src/ui/updates.ts` decides whether to offer it. The web view cannot reach a network: `MainActivity` blocks it, and the content security policy allows only the app's own files.

## SMS

```
SmsReceiver (Kotlin) → sms_queue table → ingestSms (TypeScript) → transaction or review list
```

The receiver only filters and queues. All parsing is in `src/core`, shared with pasted messages. Messages leave the queue only after the resulting state is saved, and fingerprints prevent repeats if that step is interrupted. See [sms-parsing.md](sms-parsing.md).
