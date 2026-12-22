# Courtegeous CRM V2
Internal enterprise CRM for Courtegeous Tech. JavaScript MERN, React/Vite, Tailwind CSS 4, Redux Toolkit / RTK Query for auth and API, Zustand for workspace UI, Express, MongoDB replica set, Redis/BullMQ, Gmail SMTP, Groq. No TypeScript. No default demo records. V1 PostgreSQL data is untouched; this is a new database.

## Windows laptop setup
Requirements: Node.js 22.13+ LTS (use a current patched 22.x or 24.x), Docker Desktop running, npm.

Open PowerShell in the extracted project root:
```powershell
npm ci
npm run setup
notepad .env
docker compose up -d mongo redis
docker compose run --rm mongo-init
npm run db:check
npm run db:seed
npm run dev
```
Open **http://localhost:5174**. Sign in with your own configured founder email and password in root .env. Setup creates random separate founder passwords and application keys, never overwrites an existing .env. Edit the founder email addresses before seed. Founder names default to Pranav and Prajwal. Keep passwords quoted if they contain # or spaces. Seed creates an empty company with two founders and four preset roles; running it twice doesn't overwrite accounts. No demo data. If changing founder passwords after seeding, use Account security (not .env). Never run test integrations against your real database.

Ports: UI 5174, API 4001, MongoDB 27018, Redis 6382 (separate from V1). Dev accepts localhost and 127.0.0.1 on 5174; use one consistently to preserve cookies. If startup fails, ensure Docker Desktop is running and run `docker compose ps`. If you changed ports, change the Vite proxy and root .env accordingly.

## Integrations
- Groq: set `GROQ_API_KEY`, `GROQ_MODEL` and optional comma-separated `GROQ_FALLBACK_MODELS` (current available models in your Groq console). It changes model for explicitly model-scoped quota errors or temporary model failures, not shared/account-wide quota. It receives summarized CRM data; no database credentials, raw identities or command access. Daily briefing: `AI_DAILY_BRIEFING=true` and optional `AI_BRIEFING_EMAIL=true`.
- Gmail: set `EMAIL_ENABLED=true`, `SMTP_USER`, `SMTP_PASS` (Google app password), `SMTP_PORT=465`, `EMAIL_TEST_MODE=true`, and your own `EMAIL_TEST_RECIPIENT`. Test via Email delivery page. Disable test mode only after verifying recipients. Password reset emails are deliberately disabled in test mode to prevent redirecting someone else's reset link.
- Monitoring: add a server, View details > Generate agent token. Install `infra/monitor-agent.py` on the Linux server, set the variables from the sample, run as an unprivileged user, use HTTPS. Configure check URLs locally in the agent env (one check for every app). Agent only reports metrics, no remote shell. Each server can contain many deployment records. Telemetry TTL is 30 days.
- Document uploads use private local disk (PDF/PNG/JPEG, 10 MB, MIME signature check, attachment download); back up that directory together with the database. Not a malware scanner.

## Workflows
Sales: Add leads under personal founder ownership/source, drag/move stages and log calls/meetings. Create quote with items, revise price (old versions retained), mark sent, founder accepts final quote, atomically creating client/project. Quote is locked. Project invoice drafts → issue within contract limit → record advance/partial receipt. Idempotent key prevents duplicate submission. Reverse erroneous payments with reason, never silently delete. Contract balance and invoice outstanding are distinct. Projects, milestones, tasks, commitments, warranty/AMC, expenses, contracts, domains/SSL, deployments, servers, backups, documents, tickets, approvals, roles and user management use controlled updates. Most mutable records support archive/restore; financial ledger and approved records retain history. Tickets support internal/public comments; engineers cannot mark resolved or closed directly; founder reviews. Approval records do not execute a deployment or financial operation automatically. Custom roles define permissions and all/assigned/client scope, and founders select project members.

## Testing
```powershell
npm run check
npm test
npm run build
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27018/cos_test_local?directConnection=true&replicaSet=rs0"
npm run test:integration
```
Integration test drops ONLY the explicitly named cos_test_* database. Do not point it at a live database. Unit tests cover arithmetic, password hashing, JWT/encryption, RBAC, input validation, origin checks, AI fallback. GitHub Actions repeats these checks and dependency audit.

## Production
Vercel static frontend alone is not sufficient for persistent workers, telemetry and secure same-origin session cookies. Recommended: your dedicated server runs app + worker + private Redis, plus authenticated external MongoDB replica set (MongoDB Atlas/private replica set); Nginx terminates HTTPS. Set root .env APP_URL to HTTPS CRM subdomain, NODE_ENV=production, trusted proxy only behind your own reverse proxy, authenticated MONGODB_URI and strong unique secrets. Do not expose database or Redis ports. Run:
```bash
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml run --rm app npm run db:seed
docker compose -f docker-compose.prod.yml up -d
```
Use the sample Nginx configuration with your own domain and certificates. Keep the .env excluded from Git; if deployed secrets leak, rotate immediately. Store encrypted off-server backups of MongoDB + local document disk and test restoration. Development Compose is localhost-only, unauthenticated MongoDB and Redis: never use it as a public production database. Seed initializes indexes, including TTL and uniqueness indexes; run it on blank databases before starting. For migration from V1, plan validated export/import separately; not automated.

## Security boundaries / known limitations
- HttpOnly access/opaque refresh cookies, CSRF header, rotation, session revocation, Argon2id, optional authenticator MFA, password-reset expiry, role and organization scope, field allowlists, API rate limits, Helmet, audit history and transaction-safe financial workflows.
- App is designed for single-company / single API replica initially. Rate-limit counters and AI cooldowns are process-local; configure shared counters, queue singleton scheduling and external monitoring before scaling horizontally.
- Frontend uses simple drag-and-drop, reusable forms and tables; lists page through records in core CRUD. Some specialized ledgers are capped at 500 latest entries. Large volume needs server-side querying and pagination.
- No automated V1 migration, malware scanner, S3/MinIO integration, third-party pentest/security certification, automatic DB backups, formal GST invoice/accounting compliance, or browser push. Verify and harden before internet exposure. No real email/Groq calls are made by tests.
