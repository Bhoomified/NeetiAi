# Running NeetiAi

The Next.js UI talks to the finance API. Only the finance API has SQL access. The separate private DistilBERT service accepts a message and returns intent and entities. It has no database connection or Supabase dependency. Keep port 8010 private and do not inject database credentials into that process. If chat fails, recording expenses and budgeting stay available.

## Install

Use Python 3.12, uv, Git LFS and Node 24. From the root of a trusted checkout run

```sh
git lfs pull
cd backend
uv venv --python 3.12 venv
uv pip install --python venv/bin/python --torch-backend cpu -r requirements.txt
cd ../frontend
npm ci
```

Populate missing files from backend/.env.example and frontend/.env.example as backend/.env and frontend/.env.local. Use the same Supabase project for both. Only the public URL and anonymous browser key belong in the frontend. Keep database and service-role credentials out of Next.js. For local development the API can read the two public values directly from frontend/.env.local. Browser variables are embedded at build time. Configure the login redirect URL for /dashboard in Supabase. Restart the API after changing auth settings.

## Start in separate shells

```sh
# From backend, with a local development database
DATABASE_URL=sqlite:///./neetiai.db OMP_NUM_THREADS=2 venv/bin/python -m uvicorn app.main:app --reload

# From backend, using the Git LFS weights
HF_HUB_OFFLINE=1 OMP_NUM_THREADS=2 venv/bin/python -m uvicorn app.intent_service:app --port 8010

# From frontend
npm run dev
```

Check /ready on both ports 8000 and 8010 and /login on 3000. An anonymous request to /transactions/1 should return 401. Configure WEB_ORIGINS and NEXT_PUBLIC_API_URL for non-local hosts. Use private, encrypted service networking for INTENT_URL across machines. Restrict outbound HTTPS to the configured Supabase project and api.mfapi.in as needed. Never expose the private intent endpoint to browsers.

From backend run `venv/bin/python -m unittest discover -s tests`. Tests use disposable SQLite and simulated account identities. From frontend run `npm run build` with the development server stopped. Font files ship through npm. From the repo root run `OPENBLAS_NUM_THREADS=1 backend/venv/bin/python notebooks/merchant_baseline.py`. On Kaggle attach the CSV and script as inputs and run the script with the CSV path as its first argument. No GPU is required. The benchmark never overwrites shipped models.

## Database decision for Bhoomi

For an early student pilot keep Supabase Auth and Postgres together. The simplest way to avoid inactivity pauses is to put the project on a paid plan that excludes them. Check current terms and costs at https://supabase.com/pricing and the project status in the console. A fixed two-week lifetime is unverified. Set billing alerts and use the session pooler for modest persistent API workloads. Connection health checks discard stale connections. They cannot unpause a project.

On a zero budget use SQLite for disposable development. A managed Postgres provider that automatically wakes from idle is another option for a pilot, but moving SQL alone leaves Supabase Auth as a dependency. Avoid artificial traffic to keep a free instance awake. Compare restore windows, regional latency, egress and idle limits before migrating.

Before any production use

1. Rotate any exposed secrets. Check historical commits and forks. Rerun real sign-in, sign-out, token expiry, provider collision and cross-account checks in staging.
2. Keep tables private from the Supabase Data API. Inspect schema exposure, grants and RLS for anonymous and authenticated roles independently of API checks. Verify existing accounts have the correct supabase_uid. Never auto-link by email.
3. Back up and restore into staging first. The API only auto-creates SQLite tables. For an empty development Postgres database provision the schema explicitly from backend with the intended DATABASE_URL and `venv/bin/python -c 'import app.models; from app.database import create_db_and_tables; create_db_and_tables()'`. This does not migrate existing tables. Review a versioned migration, constraints and indexes before production. Use TLS with trusted certificates and a restricted runtime role.
4. Monitor /ready, auth failures, latency and backups. Set a restore drill and retention/deletion policy. Do not log tokens, raw bank descriptions, account identifiers, prompts or CSV files.

## Planner and bank imports

Before deploying this branch against an existing PostgreSQL database, back it up and apply [001_recurring.sql](../backend/migrations/001_recurring.sql) once in staging. The script expects the existing user table. It creates recurringexpense with row-level security enabled and no browser policies. The trusted API needs table and sequence access and an appropriate RLS policy if it runs as a non-owner. Test the exact API role in staging, including writing and advancing a bill. Avoid granting browser roles direct access. The /ready check now requires the new table. SQLite creates it on API restart.

For an example, enter ₹2,000 on hand, a ₹100 buffer and one ₹500 monthly bill due today. With income seven days away, the estimated daily limit is ₹200. The estimate divides remaining paise by the days before payday and rounds down. It reserves all unpaid occurrences through payday inclusive, including overdue bills. It assumes no future income, excludes unentered commitments and never reads or saves a bank balance automatically. Update the balance after payments and recalculate. The budget optimizer remains a separate forecast.

Weekly bills repeat every seven days. A monthly 31st bill falls on February’s last day and returns to the 31st in March. Log paid adds an uncategorized transaction today and advances one occurrence. Already logged only advances. Stop removes future reservations and preserves past expenses. These actions never initiate payments. Replace a schedule by stopping it and adding the first unpaid occurrence again.

The dashboard previews UTF-8 CSV in the browser. Remove statement cover lines, summaries and footers first. Use Indian day-first or ISO dates. Supported examples include

```csv
Date,Narration,Withdrawal Amt.,Deposit Amt.
29/02/24,Cafe,105.50,
01/03/24,Allowance,,2500
```

```csv
Txn Date,Description,Amount,Dr/Cr
01-03-2024,Metro,80,DR
02-03-2024,Refund,40,CR
```

Review descriptions, remove personal data and deselect transfers, already-paid bills or duplicate purchases. Credits are excluded. The browser sends only normalized selected rows after confirmation. File limit is 1 MB with up to 100 expenses per submission. An exact repeat of an imported date, merchant and amount is skipped for the same account. Different descriptions or manually logged transactions with a different timestamp can duplicate. Concurrent uploads are not serialized. PDFs, workbooks, ambiguous amount-only bank exports and account syncing are unsupported. From frontend with Node 24 run `node --test tests/statement.mjs`.
