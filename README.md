# Llano Selecta POS and Inventory

Point of sale, booking, freezer van receiving, inventory, delivery, reconciliation, store, freezer, and reporting tools for the Valencia, Cabanglasan, and San Fernando areas.

## Local setup

1. Copy `server/.env.example` to `server/.env` and set a private `JWT_SECRET`. The real `server/.env` file is ignored by Git.
2. From the project folder, run:

   ```powershell
   npm run install:all
   npm run setup
   ```

   `npm run setup` prepares the local SQLite schema and ensures the initial accounts and settings exist. The local database file is `server/prisma/pos_local.db`. Setup preserves existing account passwords and statuses. The optional `npm run prisma:seed` command adds sample operating records; use it only in a development database.

`server/prisma/schema.sqlite.prisma` is the source of truth for local SQLite and the Turso/libSQL production database. The MySQL schema remains available with `npm run setup:mysql`.

After setup, start the system from the project folder with:

```powershell
npm run dev
```

- Web app: <http://localhost:5173>
- API health: <http://localhost:5000/api/health>

## First sign-in

| Role | Username | Initial password |
| --- | --- | --- |
| Admin | `admin` | `admin123` |
| Staff | `staff` | `staff123` |

Change these passwords after the first sign-in. Admins can add, edit, disable, re-enable, or delete staff accounts in **Settings → Staff Accounts**. At least one active Admin account must remain.

## Daily workflows

- Book stores by area and choose product category and flavor.
- New bookings start as **Booked**, receive a unique `BK-YYYY-NNN` number, and are saved to the database. Creating a booking does not change inventory.
- Record freezer van receipts with the receipt image, date, time, and received quantities. Saleable quantities and damaged stock are posted to inventory history together.
- Create area-specific delivery runs from that area's waiting bookings. Record Cash, GCash, or bank check payments, missing goods, and BO returns at each stop. Reconcile completed runs to close out stock and update booking statuses. Failed stops are recorded as backloads.
- Store and freezer lists feed the other modules' area-filtered dropdowns. Staff notifications show incoming bookings, deliveries, receipts, and low stock.

## Build checks

```powershell
npm run build
npm test
```

## Online and offline databases

The laptop uses Laragon MySQL (`DB_PROVIDER=mysql`, database `llano_selecta_db`). That keeps working when the internet is down. Start Laragon, then run `npm run dev`.

The Vercel site cannot reach Laragon. It uses Supabase Postgres. Set these Vercel environment variables:

- `DB_PROVIDER=supabase`
- `SUPABASE_DATABASE_URL` — Supabase pooled connection, port 6543
- `SUPABASE_DIRECT_URL` — Supabase direct connection, port 5432
- `JWT_SECRET` — a long private secret, different from any shared example

From the project folder, with those two Supabase URLs also present in `server/.env`, publish the current Laragon records once:

```powershell
npm run db:copy:laragon-to-supabase
```

That creates the Supabase tables and copies the Laragon rows. It does not change the Laragon database. Later edits on the laptop stay in Laragon until you run the copy again. Edits on the public site stay in Supabase.

Persistent image and receipt uploads on Vercel use Vercel Blob through `BLOB_READ_WRITE_TOKEN`. Vercel Functions cannot retain files written to their local filesystem.
