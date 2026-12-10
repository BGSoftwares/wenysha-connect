# Production readiness implementation prompt

Copy this prompt into an authorized coding session for this repository:

> Improve the Wenysha Connect system's production readiness based on the existing code and deployment configuration. Start by inspecting `AGENTS.md`, `docs/SECURITY.md`, `docs/OPERATIONS.md`, `.github/workflows/ci.yml`, the authentication client/backend, Nginx CSP settings, Accounts dashboard polling hooks, and finance balance queries. Preserve existing user changes and accounting behavior.
>
> ## Required work
>
> 1. **Harden browser token storage.** Replace long-lived refresh-token storage in `localStorage` with a secure `HttpOnly`, `Secure`, appropriately `SameSite` cookie flow for browser sessions. Add the required CSRF checks and credentialed CORS behavior for supported origins. Inspect every frontend, mobile, desktop, and API client before changing contracts; preserve or provide a secure supported path for non-browser clients. Do not leave an insecure browser fallback that continues writing refresh tokens to `localStorage`. Add tests for sign-in, refresh, logout, expiry, rotation/revocation, CSRF rejection, and concurrent refresh behavior.
>
> 2. **Move CSP from report-only to enforced safely.** First identify all legitimate production origins and inline/eval dependencies used by the app, including configured Supabase features. Remove unsafe dependencies where practical; use nonces or hashes when needed. Add or update a report endpoint and tests/smoke checks. Enforce the policy only after the allowed sources are explicit and the frontend, auth, uploads, reports, and payment flows work under it. Do not add broad wildcards or `unsafe-eval` just to silence violations.
>
> 3. **Reduce Accounts dashboard request pressure.** The recommendations view currently refreshes balances and online payments every 15 seconds and unmatched deposits every 20 seconds. Avoid synchronized polling storms: pause polling for hidden tabs and inactive views, stagger refreshes, and choose a slower interval appropriate to each data type. Keep immediate cache invalidation after a recorded/voided payment or invoice change. Add a small role-authorized server summary for recommendation counts/totals so the card does not repeatedly fetch and scan every student's full balance list. Preserve full arrays where needed for totals, exports, edits, and financial running-balance statements, as required by `AGENTS.md`.
>
> 4. **Profile and optimize finance reads.** Inspect the balances, invoices, payments, online payments, and bank-deposit queries with realistic data on MySQL. Capture query counts, slow-query logs, and `QuerySet.explain()` plans before changing indexes or query structure. Optimize only measured bottlenecks; preserve record-level authorization and financial correctness. Add pagination only where appropriate and do not paginate financial running-balance statements. Add tests for summary accuracy, permissions, invalidation after payment changes, and large datasets.
>
> 5. **Prove capacity on an isolated staging stack.** Use synthetic accounts and data only. Run against the intended Linux deployment shape: Nginx, the configured Gunicorn worker model, MySQL, and shared Redis. Model a realistic mix of students, parents, teachers, Accounts staff, and admins with think time; distinguish 1,000 active sessions from 1,000 simultaneous in-flight requests. Ramp through 100, 250, 500, 750, and 1,000 users, sustain 1,000 for 30 minutes, spike to 1,200, and observe recovery. Use a Linux Locust load generator (distributed workers if the generator becomes CPU-bound). Record endpoint p50/p95/p99, request rate, error/timeout rates, worker CPU/RAM and saturation, database CPU/connections/locks/slow queries, Redis memory/evictions, and Nginx 5xx/active connections. Stop if errors exceed 5% for two minutes, p95 exceeds 5 seconds for two minutes, or any service or data-integrity check becomes unhealthy.
>
> Treat capacity as **not proven** unless the 1,000-user sustain meets all of these: ordinary-read p95 below 1 second; p99 below 2 seconds; non-provider HTTP error rate below 0.5%; no timeouts or data-integrity failures; and all services remain healthy. Tune replica/worker counts, polling, caching, or indexes from measured bottlenecks, not rules of thumb. Never claim support above the highest sustained passing load.
>
> If the isolated production-like stack or Linux load generator is unavailable, prepare the Locust scenario and report exactly what is blocked. Do not substitute Django's development server or SQLite results for a production capacity verdict, and do not target production.
>
> 6. **Make developer setup reproducible.** Follow the documented backend virtual-environment setup and install `backend/requirements.txt` in that environment. Do not modify or commit local virtual environments, generated databases, `.env`/`deploy.env`, secrets, or test data. Fix repository setup documentation or dependency declarations only if the source of the missing dependency is verified.
>
> ## Verify and deliver
>
> Run the relevant Django tests and migration check, frontend type check, lint, build, UI tests, and available security/dependency checks. Run authentication and CSP smoke tests against a local or isolated staging environment. Report exact commands and outcomes; distinguish checks that passed from checks that could not run. Review the final diff for secret leakage, breaking client contracts, unauthorized data exposure, duplicate payment effects, and regressions to reports, exports, themes, and pagination.
>
> Commit the completed, verified changes in a focused commit. Do not deploy to production. Summarize the security changes, measured capacity (or remaining blocker), tests, commit hash, and any residual risks.

The capacity test requires an isolated production-like environment. A local Django development-server burst or SQLite run is only a preflight and must not be presented as a production result.
