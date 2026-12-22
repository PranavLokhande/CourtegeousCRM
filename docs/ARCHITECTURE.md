# Architecture and module organization
```
Browser (React / Vite / Tailwind)
   | same-origin /api, cookies + CSRF
   v
Express middleware -> Auth routes or Protected module routes
   |                   |
   |                   +-- Role + organization + assigned/client scope
   |                   +-- Allowlisted validation and audit events
   v
Mongoose -> MongoDB replica set
   |      financial mutation + audit in transactions
   |
   +-- Redis -> BullMQ SMTP workers -> Gmail
   +-- Aggregated read-only business context -> Groq model / fallback
Linux agents -> bearer-authenticated telemetry -> Metric history -> alerts
Private disk <- authorized document upload/download
```

- frontend/src/components: common UI controls, data loading, navigation, reusable record forms/table.
- frontend/src/features: authentication, account security, dashboard, generic records, finance, admin, monitoring/AI, documents.
- frontend/src/store: Redux Toolkit auth state and RTK Query API access, Zustand UI state.
- backend/src/config: database and module/role descriptors.
- backend/src/models: Mongoose schemas, unique constraints and TTL.
- backend/src/middlewares: authorization + CSRF + active session checks.
- backend/src/routes: data, finance, operations, auth, documents.
- backend/src/services: record scopes, field validation, dashboard aggregation, Groq, queue/email.
- backend/src/jobs: separate background worker for email, reminders and daily briefing.

## Money and state
All server amounts are integer paise, displayed in INR in the UI. A lead's initial estimated amount is not revenue. Quote revisions are immutable version history. Accepted quote total is the final contract value, converted to one project. The system tracks invoiced amount separately from received receipts; payment reversal retains original record. Issued invoices cannot exceed contract total. Payments are applied to a specific issued invoice, and the server calculates the remaining balance. Discounts and tax are calculated server-side.

## RBAC design
Founder has full workspace rights, including finance, team and AI. Sales sees assigned leads/contacts and quotes. Engineer sees projects where assigned lead/member plus child records and associated servers; edits tasks/tickets within project scope. Finance sees company commercial records. Optional client users can see their own projects and invoices, raise tickets and comment; internal comments excluded. Founder creates custom roles with allowed permissions and scope, and assigns members to projects. Protected finance/status operations require separate checks even when generic write exists.

## Deployment checklist
- Set production URL, TLS, firewall, secrets and authenticated MongoDB.
- Replace seed test addresses before initial bootstrap.
- Run unit and integration tests with isolated database; test sign-in and MFA in browser, test SMTP with own mailbox and Groq with configured model.
- Verify server agent on each real host, disk backups, restoration, external monitoring.
- Perform independent security and operational review before public access.
