# Project Rules

- Use the existing Lovable Cloud stock tables with anonymous link-only access because the app is intentionally shared without accounts.
- Treat Lovable Cloud as the shared source of truth and retain IndexedDB as an offline cache because stock entry must remain usable during connection loss.
- Use the existing data-free stock broadcast for catalog refreshes and row-change subscriptions for live counts and barcode links to avoid broadcasting full inventory rows.