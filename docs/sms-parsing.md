# Bank SMS parsing

## Adding a format

1. Add an **invented** message in the bank's style to the table in `tests/parse.test.ts`, with the result you expect:

   ```ts
   [
     'Rs 250.00 debited from A/c XX1234 to RAVI STORES. Ref 100000000001.',
     { kind: 'debit', amount: 250, mask: '1234', merchant: 'Ravi Stores' },
   ],
   ```

2. Run `npm run test:watch` and adjust `src/core/parse/sms.ts` until it passes, along with every existing case.
3. If the bank's sender name is new, add it to `banks` in `BankSmsFilter.kt`, with a test.

Prefer widening a general pattern to adding one for a single bank. Also add a case to the ignored list if the bank sends similar messages that are not transactions, such as reminders or declined payments.

## What happens after parsing

`ingestSms` in `src/core/ingest.ts` decides what to do:

| Situation                                                             | Result                              |
| --------------------------------------------------------------------- | ----------------------------------- |
| Account digits match one account                                      | Added, tagged **Auto**              |
| Digits missing, or they match no account                              | Review. Your choice is remembered   |
| Same amount and account as a recent entry, without a shared reference | Review as a possible repeat         |
| Same message or bank reference                                        | Skipped                             |
| Same reference on two of your accounts                                | Joined into one transfer            |
| Amount and wording match an unpaid EMI                                | Added as that EMI's payment         |
| Card bill payment                                                     | Joined to its bank debit, or review |
| OTP, payment request, upcoming debit, declined payment                | Ignored                             |
