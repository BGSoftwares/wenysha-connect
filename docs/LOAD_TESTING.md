# Isolated capacity test

This load profile is for an isolated staging deployment only. It uses synthetic accounts, performs authenticated reads, and does not record payments, start provider checkouts, import bank files, or change school records. The test ends each simulated session by revoking its refresh cookie.

## Prepare the target

Use the intended Linux deployment shape: Nginx, the configured Gunicorn replicas and workers, MySQL, and shared Redis. Provision a sanitized or synthetic dataset and enough unique test accounts for 1,200 active users. Disable live payment-provider credentials or point them at provider sandboxes. Never point this test at production or a shared school database.

Create a protected CSV outside git with these columns:

```csv
role,username,password,totp_secret
student,load-student-0001,synthetic-password,
parent,load-parent-0001,synthetic-password,
teacher,load-teacher-0001,synthetic-password,BASE32_TOTP_SECRET
accounts,load-accounts-0001,synthetic-password,BASE32_TOTP_SECRET
admin,load-admin-0001,synthetic-password,BASE32_TOTP_SECRET
```

Use lowercase role names from that example. Build the CSV mix to match actual traffic; a starting mix is 75% students, 12% parents, 9% teachers, 3% Accounts staff and 1% admins. Staff MFA accounts must use authenticator-app TOTP and provide their synthetic Base32 secret. The scenario refuses to complete an MFA login that cannot use TOTP. Protect the CSV as a credential file, keep it outside the repository, and delete it after the run.

Set up the Linux load generator and run the single staged profile:

```sh
python3 -m venv .venv-load
. .venv-load/bin/activate
python -m pip install -r scripts/load/requirements.txt
mkdir -p results
LOAD_TEST_STAGING=1 \
LOAD_ACCOUNTS_CSV=/secure/staging/load-accounts.csv \
python -m locust -f scripts/load/locustfile.py \
  --headless \
  --host=https://staging.example.org \
  --csv=results/capacity \
  --csv-full-history \
  --stop-timeout=30
```

The profile holds each of 100, 250, 500 and 750 users for about four minutes, holds 1,000 users for over 30 minutes, spikes to 1,200 for about five minutes, then drops to 750 to measure recovery. `--csv-full-history` records the per-second history alongside aggregate request statistics. Locust documents the [headless options and CSV output](https://docs.locust.io/en/stable/configuration.html) and [custom staged load shapes](https://docs.locust.io/en/stable/custom-load-shape.html).

Use a separate, disjoint account CSV for every Locust worker if the generator becomes CPU-bound and the test is distributed. Each worker consumes its local CSV once; do not reuse the same user pool across workers. Confirm the workers collectively have at least 1,200 unique accounts in the intended role mix.

## Monitor and stop conditions

Capture endpoint request rate and p50/p95/p99 latency, HTTP failures and timeouts, plus user-flow failures. At the same time record Nginx 5xx and active connections; Gunicorn worker saturation, CPU and RSS; MySQL CPU, active connections, locks and slow queries; Redis memory and evictions; and host CPU and memory on the load generator. Stop the run if non-provider errors exceed 5% for two minutes, p95 exceeds 5 seconds for two minutes, or any service or data-integrity check becomes unhealthy.

The 1,000-user stage passes only if ordinary-read p95 stays below 1 second, p99 below 2 seconds, non-provider HTTP errors below 0.5%, there are no timeouts or data-integrity failures, and all services stay healthy. Report the actual environment size, dataset counts, role mix, measured highest passing user count and endpoint-level results. A Locust run on SQLite, Django's development server, or a shared production database is not capacity evidence.

## MySQL finance profiling

Do not add finance indexes based only on intuition. Against the same synthetic staging dataset, capture query count and duration for the full balances list, recommendation summary, invoices, payments, online payments and bank deposits. Enable MySQL's slow-query log for the test window and run `QuerySet.explain(format="JSON")` for the invoice group-by and queue filters on MySQL. Compare the plans and slow-query output before changing the ORM or adding a migration; then repeat the same measurements and correctness checks after an evidence-based change. Do not enable verbose SQL logging on a live school database.

The repository currently contains the Locust scenario and a 1,000-balance aggregate correctness test. The actual MySQL query profile and the staged capacity run remain measurements to perform on the isolated Linux deployment.
