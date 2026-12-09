# Operations guide

Everything needed to deploy, secure, back up and test the school portal.

## 1. First deploy (Docker)

Run these on the server, in the folder that holds `docker-compose.yml`:

```sh
sh scripts/generate-secrets.sh        # writes deploy.env with fresh random secrets
nano deploy.env                       # set DOMAIN, TLS_CERT_DIR and the MYSQL_* values (and BACKUP_REMOTE, see section 3)
bash scripts/preflight.sh             # checks settings, certificate, MySQL reachability; lists what to fix
docker compose --env-file deploy.env up --build -d
docker compose --env-file deploy.env ps                    # migrate = exited (0), the rest = running/healthy
sh scripts/smoke-test.sh https://YOUR_DOMAIN               # health, headers, sign-in refusal, private paths
```

The whole sequence above (build, start, smoke test, backup, restore) is rehearsed on every pull request by the
"Docker stack" job in CI, on a throw-away MySQL, so a broken compose file or Dockerfile is caught before it reaches you.
It cannot test your own domain, certificate or MySQL server, which is what `preflight.sh` and `smoke-test.sh` are for.
For a real sign-in check, add `SMOKE_USER=name SMOKE_PASS=... ` before `sh scripts/smoke-test.sh` (use an account without two-step verification).

If `up` fails, `docker compose --env-file deploy.env logs migrate backend` shows why. The most common causes are a
missing value in `deploy.env`, a MySQL host the server cannot reach, or a TLS folder without `fullchain.pem` / `privkey.pem`.

## 2. Rotate secrets and default passwords

- **Secrets:** `sh scripts/generate-secrets.sh` keeps the old file as `deploy.env.old`, then restart with
  `docker compose --env-file deploy.env up -d`. Changing `DJANGO_SECRET_KEY` signs everyone out. If `MFA_ENCRYPTION_KEY`
  was empty, it also resets everyone's authenticator app, so set that key once and keep it.
  Rotating `BACKUP_ENCRYPTION_PASSPHRASE` makes older database and media archives unreadable with the new value; keep the old
  passphrase in the password manager until every archive encrypted with it has expired or been deliberately removed.
  Change the MySQL password inside MySQL first, then update `MYSQL_PASSWORD`.
- **Default passwords:**
  ```sh
  docker compose --env-file deploy.env run --rm backend python manage.py rotate_default_passwords --dry-run
  docker compose --env-file deploy.env run --rm backend python manage.py rotate_default_passwords
  ```
  It finds accounts still using a seed or username-based password, gives each a random one (printed once), signs them out
  and forces a new password at next sign-in. Delete `deploy.env.old` and any chat messages that contained old secrets.

## 3. Daily backups

The `backup` service dumps the database and zips the uploaded files every day at `BACKUP_HOUR` (UTC) into `BACKUP_DIR`
(default `./backups`), keeping `BACKUP_KEEP_DAYS` days. A failed dump never replaces an older good one.

**Copy them off the server.** `BACKUP_REMOTE` and `BACKUP_ENCRYPTION_PASSPHRASE` are required for the production stack. Set
`BACKUP_REMOTE` to a named rclone destination in `deploy.env`; use a remote name made of letters, numbers, or underscores. Local
paths and the rclone local backend are rejected in production so a server-local folder cannot be mistaken for an off-site copy.
Every backup is uploaded after it is made, the upload size is checked, and copies older than
`BACKUP_REMOTE_KEEP_DAYS` are removed from the destination. Any rclone destination works (S3-compatible buckets such as Backblaze,
Wasabi, Cloudflare R2 or AWS; SFTP; Google Drive; Dropbox; OneDrive; another server's folder). See `deploy.env.example` for the
S3 settings, or https://rclone.org/docs/ for other providers. Set options as `RCLONE_CONFIG_<NAME>_<OPTION>=value`. If the upload
fails, the local backup is kept and the status turns to failed.

The local rclone backend is refused in production. `ALLOW_LOCAL_BACKUP_REMOTE=1` exists only for the isolated CI stack; do not set
it on the live deployment. The preflight also requires the named remote's `RCLONE_CONFIG_<NAME>_TYPE` setting and a 32-character
or longer encryption passphrase. `generate-secrets.sh` creates a suitable passphrase.

**Encrypt them.** Set `BACKUP_ENCRYPTION_PASSPHRASE` (`generate-secrets.sh` creates one) and every file is encrypted with AES-256
before it is stored or uploaded, so a stolen bucket or disk reveals nothing. Store the passphrase in a password manager:
without it the backups cannot be opened. Encrypted files end in `.enc`.

```sh
docker compose --env-file deploy.env logs backup               # shows "next run in ...s" and each result
docker compose --env-file deploy.env run --rm -e BACKUP_ONCE=1 backup   # take a backup right now
sh scripts/backup-status.sh                                    # OK only if the last encrypted off-site backup is under 26h old
sh scripts/restore.sh backups/db-YYYYMMDD-HHMMSS.sql.gz.enc    # replace the configured database (asks you to type RESTORE)
```

`backup-status.sh` exits non-zero when the last backup failed, is too old, or never ran. Run it from cron or point an uptime
monitor at it so a silent failure is noticed the same day. CI uses a local rclone remote as a stand-in, then restores both the
database and media from those copied artifacts on every change to the deployment stack; it does not verify your provider credentials.
For an operational database restore drill, create an empty database on a separate staging MySQL server, then copy the production
environment file to a protected test file and change only `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, and
`MYSQL_PASSWORD` to point at that staging database. Keep the same rclone config and backup passphrase so the encrypted artifact
can be opened. Download a recent encrypted database backup from the remote with rclone, then restore it using the staging file:

```sh
cp deploy.env deploy.restore-test.env
chmod 600 deploy.restore-test.env
# Edit deploy.restore-test.env so its MYSQL_* values point to an empty, separate staging database.
rclone copyto offsite:my-school-backups/portal/db-YYYYMMDD-HHMMSS.sql.gz.enc ./backups/db-YYYYMMDD-HHMMSS.sql.gz.enc
sh scripts/restore.sh ./backups/db-YYYYMMDD-HHMMSS.sql.gz.enc ./deploy.restore-test.env
```

The restore command prints which environment file it will use and asks for `RESTORE`. Confirm the test file points to the staging
database before continuing. A wrong passphrase or damaged file stops before any SQL is imported. Verify expected tables and records
in staging, then remove the test database and protected env copy. Repeat this drill at least once a term.

To test uploaded-file recovery, use a separate staging deployment with its own Compose project and `media_data` volume. Copy a
recent `media-*.tar.gz.enc` artifact from the remote, then run `sh scripts/restore-media.sh <artifact>` from that staging deployment.
The command replaces the target project's shared media volume only after validating and staging the archive. Verify representative
files in staging; never run this command against the live Compose project as a drill.

Local development with SQLite: copy `backend/db.sqlite3` while the server is stopped. It is no longer tracked by git.

### Backups from the portals

- **Admin portal → Backups:** Back up now saves a ZIP of the school's records (one JSON file per table) on the server,
  optionally with uploaded files. The list shows each backup with Download and Delete. The newest `BACKUP_MAX_FILES`
  (default 30) are kept, and a second backup within 30 seconds is refused.
  Passwords, hashes, tokens, authenticator secrets and per-user preferences are never written, and accounts are saved
  without passwords. So this is a records backup: restore from the daily database backup after a failure.
- **Teacher portal → Backup:** downloads a ZIP of CSV files (students, marks, attendance, allocations) for that
  teacher's own classes and subjects only. No addresses, birth dates, contacts or fees.
- Archives live in `DJANGO_BACKUP_ROOT` (`/app/backups`, the `portal_backups` volume), outside the media folder, so nginx
  never serves them. They are only reachable through the signed-in admin endpoints below.

| Endpoint | Who | What |
|---|---|---|
| `GET /api/auth/backups/` | Admin | List saved backups |
| `POST /api/auth/backups/` | Admin | Make one (`{"include_files": true}` adds uploads) |
| `GET /api/auth/backups/<name>/` | Admin | Download |
| `DELETE /api/auth/backups/<name>/` | Admin | Delete |
| `GET /api/auth/backups/my-data/` | Teacher | Download own teaching data |

## 4. Dashboard data

The admin dashboard charts and events come from `GET /api/auth/dashboard/summary/` (admins only):

- Attendance trend: share of present and late marks per month, last 7 months.
- Average marks: mean percentage per subject from entered exam marks, top 8.
- Upcoming events: exams that have not ended, plus holidays and closures from the school calendar.

Teacher, student and accounts dashboards use `GET /api/auth/dashboard/mine/`, which returns the same charts limited to the
signed-in user's own records:

- **Teacher:** attendance for their classes, marks for the classes and subjects they teach.
- **Student:** their own attendance and marks. **Parent:** their children's. Both see marks only from exams whose results are published.
- **Accounts:** no academic charts, just the events calendar.

Empty data shows an empty state, never made-up numbers.

## 5. Dependencies and updates

- CI fails on any high or critical advisory in production npm packages (`scripts/audit-gate.mjs`) and on Python advisories (`pip-audit`).
  An advisory can be accepted only by adding it to the `ACCEPTED` list in `scripts/audit-gate.mjs` with a reason and a review date;
  the check fails again once that date passes. No high or critical production npm advisory is currently accepted.
- Dependabot opens weekly update pull requests. Merge them once CI is green.
- The frontend builds on Node 22 (Dockerfile and CI).
- nginx re-resolves the `backend` name every 10 seconds, so recreating or scaling backend containers needs no nginx reload.
- Refresh tokens rotate, so the browser shares one refresh call between requests that expire together; two tabs recover from each other's rotation.

## 6. Tests

- Backend: `cd backend && python manage.py test`
- Frontend: install the test tools once, then run them. CI does the same.
  ```sh
  npm install --no-save --no-package-lock vitest@2.1.9 jsdom@25.0.1 @testing-library/react@16.1.0 @testing-library/dom@10.4.0
  npm run test:ui
  ```

The isolated MySQL/Redis/Nginx/Gunicorn capacity runbook and role-based Locust scenario are in
[`docs/LOAD_TESTING.md`](LOAD_TESTING.md). Run them only against synthetic staging data.

## 7. Fee payments (EcoCash, ZimSwitch and the bank)

Every route ends in the same place: a `Payment` row on the invoice. The student's account, the parent's view and the
Accounts portal all read those rows, so the ledger changes as soon as the transaction commits. Finance mutations
invalidate totals in the current session; open balance lists poll less often, and inactive tabs pause their polling.
The Accounts recommendation card uses a compact server summary instead of downloading every learner balance.

| How the parent pays | What credits it | Needs |
|---|---|---|
| EcoCash (portal) | The provider confirms the charge. The portal polls, and the `payments-worker` service also checks every 60 s, so it is credited even if the parent closes the browser. | `ECOCASH_*` in `deploy.env` |
| ZimSwitch card (portal) | Same as above, after the hosted checkout returns. The amount and currency are checked against the invoice. | `ZIMSWITCH_*` in `deploy.env` |
| Paynow (portal) | Paynow confirms the payment. The result post is signature-checked and then verified by asking Paynow directly; the worker also polls. Amount is checked against the invoice. | `PAYNOW_*` in `deploy.env` |
| Bank deposit or transfer | A bank credit matched by the **invoice number** (or student ID) in the bank reference. | Statement CSV import, or the bank feed below |

Bank deposits are never matched on guesswork. A deposit is credited automatically only when its reference names exactly one
invoice, the currency matches and the amount fits the balance. Everything else waits in **Accounts → Bank Deposits → Needs review**,
where Accounts picks the invoice. The bank's transaction id is unique, so re-importing a statement or a webhook retry never credits twice.

**Turning it on**
1. Put the merchant values in `deploy.env` (see `deploy.env.example`), then `docker compose --env-file deploy.env up -d`. The `payments-worker` service starts with the stack.
2. Ask EcoCash/your acquiring bank for the sandbox first and make one small test payment per method before going live.
3. For bank deposits, either upload the CSV statement from internet banking in Accounts → Bank Deposits, or, if your bank can push credits, give it
   `https://<your domain>/api/finance/bank-deposits/webhook/` and set `BANK_WEBHOOK_SECRET`. The bank signs the raw body with HMAC-SHA256 and sends it
   as `X-Bank-Signature`. Body: `{"transactions":[{"transaction_id","amount","currency","date","reference","payer_name"}]}`.

**Paynow.** Create an *integration* in your Paynow merchant account, copy its ID and key into `deploy.env` (`PAYNOW_INTEGRATION_ID`, `PAYNOW_INTEGRATION_KEY`)
and set the result URL in Paynow to `https://<your domain>/api/finance/paynow/result/`. Parents choose *Paynow* and then either the Paynow page (cards and wallets)
or an EcoCash / OneMoney prompt on their phone. Test with Paynow's test mode first (see `PAYNOW_AUTH_EMAIL` in `deploy.env.example`).

**Not verified here:** the EcoCash and ZimSwitch calls follow the adapters already in `backend/finance/gateways.py`, but they have never been run
against the live providers from this environment. Test with sandbox credentials before taking real money. Whether your bank offers a push feed is
the bank's decision; the CSV import works with any bank.

## 8. Student numbers

Every student has one student number (for example `AbleGodStudent00042`). It is issued automatically when the student is created,
by a counter that only moves forward, so:
- two students never share a number (case differences count as the same number);
- a number is never given to another child, even after the first student is deleted;
- the number cannot be edited (API, admin or code). Invoices, receipts, report cards, attendance and the parent portal all show it,
  and bank deposits are matched to the student by it.

On the first deploy of this change the migration numbers every student who had none and leaves existing numbers untouched. To check
at any time: `docker compose run --rm backend python manage.py audit_student_numbers --dry-run` (drop `--dry-run` to issue missing numbers).

## Mobile apps (Android and iPhone)

- **Everyone:** the site is installable (web app manifest and service worker in `public/`). The "Get the app" button in every dashboard header explains how.
- **Android:** the "Android app" GitHub workflow builds an `.apk` and publishes it as the `android-latest` release. One-time setup: add a repository variable `APP_URL` (Settings, Secrets and variables, Actions, Variables) holding the live portal address, then run the workflow from the Actions tab. The app is a thin wrapper that opens the live portal, so portal updates reach the app without a new build. It is a debug-signed APK for direct install; the Google Play Store would need a release-signed build and a Play developer account.
- **iPhone / iPad:** an App Store app needs a Mac and a paid Apple Developer account. Until then iPhone users open the portal in Safari and choose Share, Add to Home Screen.
- **Windows and Linux computers:** the "Desktop app" workflow builds a Windows installer (`.exe`) and Linux packages (`.AppImage`, `.deb`) and publishes them as the `desktop-latest` release. It uses the same `APP_URL` variable; run it from the Actions tab. The installers are unsigned, so Windows SmartScreen shows a warning the first time (More info, Run anyway); a code-signing certificate removes it. Chrome and Edge users can also install straight from the address bar with no download.
- To host the APK somewhere else, set `VITE_ANDROID_APK_URL` when building the frontend (likewise `VITE_WINDOWS_INSTALLER_URL`, `VITE_LINUX_APPIMAGE_URL`, `VITE_LINUX_DEB_URL`).

## Fixed report card positions

When an exam's results are published, every active learner's class and year-group position is saved (`PublishedRanking`).
Parents, students and teachers then see those saved positions, so correcting a mark later changes the marks but never moves a
published position. Republishing an exam (unpublish, then publish again) replaces the saved positions with fresh ones.

Exams published before this change have no saved positions and keep using live rankings. To fix their positions as they stand now:

```sh
docker compose --env-file deploy.env run --rm backend python manage.py freeze_published_rankings --dry-run
docker compose --env-file deploy.env run --rm backend python manage.py freeze_published_rankings
```
