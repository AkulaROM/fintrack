# FinTrack V1

A local-first personal finance PWA prototype for iPhone.

## Included in V1
- Dashboard
- Manual income/expense/transfer entry
- Accounts and credit cards
- Custom categories
- Excel/CSV statement import using SheetJS
- Basic exact-match duplicate skipping
- Transaction filters
- CSV export
- JSON backup/restore
- Installable PWA shell

## Run
Serve this folder from any static web server. Do not open index.html directly if you want service-worker/PWA behavior.

Example with Python:
`python3 -m http.server 8080`
Then open `http://localhost:8080` on a browser.

For iPhone use, publish the folder on a static HTTPS host (for example GitHub Pages) and add it to Home Screen in Safari.

## Next build milestone
Improve statement matching with fuzzy merchant matching, credit-card statement-cycle logic, reconciliation review screen, IndexedDB storage, proper XLSX export, recurring transactions, and net-worth tracking.
