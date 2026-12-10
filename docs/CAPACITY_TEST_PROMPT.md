# Capacity test prompt: 1,000 concurrent users

Copy this prompt when preparing an authorized capacity test:

> Assess whether the school portal can safely serve 1,000 concurrent active users. Run the test only against an isolated, production-like staging deployment using synthetic accounts and data. Do not target production or a shared database. Confirm the exact target, test window, and cleanup plan before starting.
>
> Model the normal role mix (students, parents, teachers, Accounts staff, and administrators) with realistic think time. Exercise login, each role's dashboard, paginated lists, reports, attendance, and read-only finance views. Include payment recording only with synthetic invoices and payment methods that cannot contact a real provider. Ramp through 100, 250, 500, 750, and 1,000 active users, then sustain 1,000 for at least 30 minutes; include a short 1,200-user spike and a recovery period.
>
> Record request rate, p50/p95/p99 latency by endpoint, HTTP error rate, timeouts, and user-flow failures. Monitor Nginx active connections and 5xx responses, Django/Gunicorn worker saturation and memory, MySQL CPU/connections/slow queries/locks, and Redis memory/evictions. Stop if the database becomes unhealthy, error rate exceeds 5% for two minutes, or p95 exceeds 5 seconds for two minutes.
>
> Treat the system as passing only if, during the 1,000-user sustain, p95 for ordinary reads stays below 1 second, p99 stays below 2 seconds, non-provider HTTP errors stay below 0.5%, there are no data-integrity failures, and all services remain healthy. Report the environment size, dataset size, user mix, measured results, bottlenecks, and recommended next capacity step. Do not claim capacity beyond the highest sustained load that meets these thresholds.

The local development burst is a preflight only. A final capacity decision requires this prompt to be run against the same MySQL/Redis/Nginx/Gunicorn shape intended for deployment.
