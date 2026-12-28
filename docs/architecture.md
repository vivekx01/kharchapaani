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
- **A balance reported by the bank** is recorded as an `adjustment` for the difference, visible in the list.

Transactions dated before an account's opening balance appear in the list but do not change that balance.

## Safe to Spend

```
income this cycle (or the monthly budget, before any income)
  − your share of spending, less refunds
  − EMIs not yet paid this cycle
```

A cycle runs from payday to payday. Transfers, settlements and adjustments are neither income nor spending.

## Drawing the screen

There is no UI framework. Each page is a function that returns markup from the `html` template tag, which escapes every value. A change edits `app.state`, then calls `commit()` to redraw and save. Buttons name their action with `data-act`, handled by one listener in `actions.ts`.

## Storage

State is saved as JSON records in SQLite, one row for each account, transaction and EMI. `Store` compares the state with what was last written and sends only the differences, in one database transaction. In a browser it uses `localStorage` instead.

If loading fails, the app shows an error and saves nothing, so readable data is never overwritten.

## SMS

```
SmsReceiver (Kotlin) → sms_queue table → ingestSms (TypeScript) → transaction or review list
```

The receiver only filters and queues. All parsing is in `src/core`, shared with pasted messages. Messages leave the queue only after the resulting state is saved, and fingerprints prevent repeats if that step is interrupted. See [sms-parsing.md](sms-parsing.md).
