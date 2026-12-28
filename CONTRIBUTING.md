# Contributing

Thank you for helping. Small, focused changes are the easiest to review. For anything large, open an issue first so we can agree on the approach.

## Never share real financial data

Issues, tests and screenshots are public. Invent all names, amounts, account digits and reference numbers, and use the sample data for screenshots.

## Set up

```sh
npm install
npm run dev
```

## Before you open a pull request

1. Run `npm run check`. CI runs the same command.
2. Add a test for any change in `src/core`. Money bugs need a test that fails without the fix.
3. For visual changes, check both themes and include screenshots.
4. Add a line under **Unreleased** in `CHANGELOG.md` if users will notice.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), such as `fix: keep split repayment when editing`.

## Principles

- **Private.** No analytics or accounts. The internet is used only for the update check in `UpdateCheck.kt`, and pull requests that use it for anything else will not be accepted.
- **Balances are calculated, never stored.** See [docs/architecture.md](docs/architecture.md).
- **When unsure, ask the user.** An unclear SMS goes to review instead of changing a balance.
- **Few dependencies.** Prefer a small function over a new package.

## Adding a bank SMS format

[docs/sms-parsing.md](docs/sms-parsing.md) walks through it. It is a good first contribution.

By contributing you agree that your work is licensed under the [MIT License](LICENSE), and to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
