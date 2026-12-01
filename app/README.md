# Money Tracker

Track spending from your monthly salary and your savings separately. Built from the Claude Design handoff in `../project/Money Tracker.dc.html`; the current look (warm palette, Plus Jakarta Sans, line icons) follows `../project/Money Tracker v2.html`.

React + Vite + TypeScript as an installable PWA. Single user, no login: data lives in this browser's `localStorage`. Use Settings › Export Excel backup to keep a copy; Settings › Restore reads that file back. CSV export is for reading in a spreadsheet only and can't be restored.

```sh
npm install
npm run dev       # local dev server
npm test          # unit tests for cycles, balances, recurring, sweep, reports, Excel backup
npm run build     # production build in dist/ (static, works from any path)
```

Live: https://monosik.github.io/Money_Tracker/ — every push to `main` is tested, built and deployed by `.github/workflows/deploy.yml`.

## How it works

- **Cycle:** runs payday to payday (`lib/dates.ts › cycleFor`).
- **Available this month:** Salary-account balances minus unpaused recurring expenses still due in this cycle.
- **Recurring rules:** each stores `nextDue`. When the app opens or the date changes, due items are logged as auto-logged transactions (`lib/maintenance.ts`). Paused rules skip ahead without logging.
- **Month-end sweep:** when a new cycle starts, the primary Salary account's (the first one) balance at the end of the last cycle becomes a pending transfer to the default savings account. Nothing changes until you tap **Done**.
- **Reconcile:** records the difference as an `adjust` ("Untracked") transaction. Negative ones count as "Unlogged spending" in Reports.
- **Account roles:** Salary, Savings and Investment. Investments show on Home and in Reports separately from savings.
- **Interest:** an income source. Log it from a savings account's detail screen, or choose **Record as interest** when a reconcile finds the bank holds more than the app. Recurring rules named "interest" or "bunga" log as interest.
- **Investment growth:** **Update value** on an investment records the change as a `revalue` transaction, a market gain or loss that doesn't count as spending or as untracked money. Growth per cycle uses only those, so money you transfer in isn't counted as growth.
- **Approved design spec:** features follow the Money Tracker design skill (2026-12-01): income categories with icons, account logos (128px PNG kept with the account), search and month filter in Transactions, add on a day from its date header, Untracked entries can get details, Spent/Income tabs in Reports, Excel backup. Investments are kept on top of the spec by choice.
- **Backup format:** the .xlsx has readable Transactions and Accounts sheets and a hidden `MoneyTrackerData` sheet holding the full data as JSON in 30,000-character cells (`lib/backup.ts`). exceljs loads only when exporting or restoring.
- **Receipt scan is a demo:** it shows example lines to review; a real reader needs OCR or an AI vision service behind a server that keeps the key private.
- **Layout:** below 1024px it's the mobile app with bottom nav. At 1024px and wider, a sidebar plus the desktop Dashboard; other screens show in a centered column.

## Limits

- The daily reminder notification is scheduled in the page, so it only fires while the app is open or in the background. It can't wake a closed app without a push server. The in-app "Nothing logged today" banner always works.
- Accounts can be added after onboarding but not edited or deleted yet.
