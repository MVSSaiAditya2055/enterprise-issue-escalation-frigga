# ResolveNow Service Desk

ResolveNow is an incrementally developed MERN service desk application. It includes employee registration/login, JWT-protected profile access, backend role-based access control, administrator user management, support account provisioning, ticket creation, assignment, editing, lifecycle management, activity history, configurable SLA policies, automated breach escalation, persistent ticket comments, user-specific in-app notifications, role-specific data dashboards, server-side ticket search, filtering, sorting, and pagination, plus administrator-accessible persistent audit records.

The API returns a consistent JSON error response for unknown `/api` endpoints. The frontend displays safe, actionable messages when a request cannot reach the server or receives an invalid response. Profile restoration preserves the saved token on network/server failures and clears it only when the API confirms the session is unauthorized.

Administrators can list and search users, provision support agent/manager accounts, update non-admin roles, and activate/deactivate non-admin accounts. Initial administrator setup uses an interactive CLI; passwords are entered without echo. Existing administrator accounts cannot be demoted or deactivated through the application. Employees see only their own tickets. Support agents see tickets assigned to them and tickets they created; managers and administrators can see the full queue. Unsupported authenticated ticket roles fail closed. Managers and administrators assign tickets to active support agents. Version checks reject stale edits, and ticket updates and their backend-generated activity entries are saved atomically in one document.

The lifecycle is Open, Assigned, In Progress, Pending, Resolved, and Closed; Closed is terminal. Legacy tickets without recorded activity or SLA snapshots remain readable and display no fabricated history. SLA policy deadlines are captured when a ticket is created, use elapsed UTC calendar time, and remain based on that original priority snapshot even if the displayed priority changes later. Pending and reassignment do not pause or reset deadlines. Reopening starts a new resolution cycle while preserving first-response data and prior cycles.

Administrators can configure response and resolution targets for the existing low, medium, high, and urgent priorities. A backend monitor runs every 60 seconds by default (`SLA_MONITOR_INTERVAL_MS` can configure 1,000–3,600,000 ms); it records response/resolution breaches and escalations without changing ticket priority, assignee, or lifecycle. Late first responses and resolutions are recorded atomically with the status change, even if they occur between monitor runs.

Ticket comments are stored separately from ticket activity history. Employees can add and view public comments on their own tickets; authorized support staff can also create and view internal notes. Closed tickets remain readable but do not accept new comments. Persistent notifications cover assignment/reassignment, status changes, public comments, internal notes, and SLA escalations. The API rechecks current ticket access and account role when listing/counting/reading notifications, so reassigned or role-changed users no longer see stale restricted notices. Internal note text is never included in notifications.

The notification dispatcher starts after database indexes and SLA policy initialization, runs every 30 seconds by default (`NOTIFICATION_DISPATCH_INTERVAL_MS` accepts 1,000–3,600,000 ms), avoids overlapping work in one process, and waits for active work at shutdown. Notification intents are written with their source ticket mutation or comment, uniquely upserted per recipient/event, and removed after successful delivery; failed intents remain retryable. Standalone MongoDB does not provide cross-document transactions, so a comment or ticket mutation can succeed while its notification is delayed until a later retry. Audit intents use this same source-document pattern where possible, but final audit records are separate documents; authentication audit writes are best-effort. Both dispatchers are process-local. Ticket search is limited to the public ticket ID, title, and description within the caller's authorized ticket scope. Role-specific dashboard statistics and SLA reports are aggregated from MongoDB records; internal notes are not searched or reported. External notification delivery and ticket deletion are not implemented.

## Requirements

- Node.js 20.19 or newer
- npm
- MongoDB (local or hosted)

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a private random value of at least 32 characters and configure `MONGODB_URI`. To run MongoDB-backed tests, uncomment and configure `MONGODB_TEST_URI` with a database name distinct from the development database.
3. Install dependencies with `npm install`.
4. Start the API and React development server with `npm run dev`.
5. To provision the initial administrator, run `npm run provision-admin -w backend` in an interactive terminal and follow the hidden-password prompt.
6. Open `http://localhost:5173`. The API listens on `http://localhost:4000`.

Do not commit `.env` or use the example JWT secret outside local setup. Use HTTPS and a deployment-specific secret in hosted environments.
The bootstrap command accepts no credentials as command-line arguments and displays no password characters. It is intended only for the first administrator; use an administrator account afterward to provision support roles.
Administrator role/status immutability is intentional: an existing administrator cannot be demoted or deactivated via the app, to prevent application-driven administrator lockout. Emergency account recovery requires an operator action in MongoDB.

## Verify

- Run backend tests with `npm test`.
- Run frontend tests with `npm test -w frontend`.
- Build the frontend with `npm run build -w frontend`.
- Check API availability at `GET http://localhost:4000/api/health`.

The API endpoints, response shapes, and role permissions are documented in [docs/API-REFERENCE.md](./docs/API-REFERENCE.md). See the [feature map](./docs/FEATURE-MAP.md), [architecture decisions](./docs/DECISIONS.md), [development log](./docs/DEVELOPMENT-LOG.md), and [testing notes](./docs/TESTING.md) for implementation status and verification. The [CodeZero activity log](./docs/CODEZERO-ACTIVITY-LOG.md) covers CodeZero assistance through Phase 6; the separate [GitHub Copilot activity log](./docs/COPILOT-ACTIVITY-LOG.md) covers Copilot-assisted work from Phase 7 onward. These logs distinguish tool-run tests from independent developer verification.

The initial SLA defaults (durations are minutes) are: low 1,440 response / 4,320 resolution; medium 480 / 2,880; high 120 / 1,440; urgent 30 / 240. Startup inserts only missing policies and never overwrites administrator edits. SLA deadlines continue to use each ticket's original priority-policy snapshot even when its displayed priority is later changed.

Phase 6 CodeZero-run verification: backend 59/59 tests, frontend 23/23 tests, and a successful production build (62 modules). Independent verification subsequently passed all 82 automated tests and seven manual browser scenarios, with a successful 62-module production build in 1.41 seconds. Documented operational and test limitations are in [docs/TESTING.md](./docs/TESTING.md).

CodeZero-run Phase 5 verification passed: backend 49/49, frontend 20/20, and a successful production build (58 modules, 1.79 seconds). The developer later independently verified backend 49/49 and frontend 20/20, with a successful 58-module production build in 2.77 seconds, and completed the manual browser checks recorded in [docs/TESTING.md](./docs/TESTING.md). The existing Mongoose deprecation warning remains non-blocking. SLA monitoring is process-local, uses elapsed calendar time, and defines first response as the first `assigned → in_progress` transition. The existing frontend test setup has no mounted React component integration tests.

The developer independently verified Phase 4: backend 37/37, frontend 16/16, and a successful production build (55 modules, 654 ms). All 28 manual browser checklist checks passed, covering employee ownership and activity, manager assignment, assigned-agent lifecycle access, administrator workflows, reassignment visibility, closure restrictions, and Phase 3 ticket compatibility. A Mongoose deprecation warning remains non-blocking. The ticket UI has utility and API-client tests but no automated React component integration tests. Full verification history is in [docs/TESTING.md](./docs/TESTING.md).

Phase 7 adds role-specific dashboards, SLA obligation analytics, and authorized server-side ticket search and filtering. Pending tickets are included in active counts and also reported as a subset. SLA approaching windows use the final 25% of each captured policy duration, capped at 24 hours; compliance rates include completed obligations only and are unavailable when none are completed. See [docs/API-REFERENCE.md](./docs/API-REFERENCE.md) for precise definitions and [docs/TESTING.md](./docs/TESTING.md) for Phase 7 verification.

Phase 7 GitHub Copilot-run verification: backend 64/64 tests and frontend 26/26 tests passed, with 0 failures or skips; the production build succeeded (63 modules transformed in 1.08 seconds), all three dashboard/ticket endpoint probes returned HTTP 200, and `git diff --check` passed. Independent developer verification subsequently passed all 64 backend and 26 frontend tests, with a successful 63-module build in 981 ms. Manual browser checks passed for all four roles.

## Phase 8 — audit logging and operational reliability

Administrators can inspect persistent, append-only audit records at
`/api/admin/audit-logs`. Successful source-document mutations persist an
allowlisted audit intent atomically with the mutation where a single MongoDB
document permits it; an in-process bounded dispatcher inserts unique audit
records and conditionally clears completed intents. Standalone MongoDB cannot
atomically commit source mutations with separate audit documents, so audit
visibility can be delayed during failures. Authentication audit persistence
is best-effort and does not change login responses. Audit records exclude
credentials, tokens, password hashes, failed-login identifiers, ticket
descriptions, comment bodies, and internal-note content.

Startup validates required configuration and initializes the database,
indexes, and default SLA policies before listening. `GET /api/health` retains
its liveness contract; `GET /api/ready` reports readiness. SIGINT/SIGTERM
shutdown drains background work and MongoDB with a bounded deadline. These
are implementation details; Phase 8 automated results and known limitations
are recorded in [docs/TESTING.md](./docs/TESTING.md). Independent developer and manual browser verification results are recorded below.

Phase 8 Copilot-run verification: backend 77/77 tests, frontend 28/28 tests,
and the 65-module production build (3.29 seconds) passed; `git diff --check`
passed.

## Phase 8 - Independent developer verification

- Backend: 77/77 tests passed (11.58 seconds).
- Frontend: 28/28 tests passed (456.24 ms).
- Total: 105 tests, zero failures, zero skips.
- Production build: 65 modules transformed in 1.46 seconds.
- Manual browser verification covered six scenarios:
  - Administrator audit interface.
  - Successful and failed authentication auditing and employee access denial.
  - Ticket creation, editing, assignment, status transitions and comment auditing.
  - Audit filtering.
  - User activation/deactivation and SLA policy update auditing.
  - Health and readiness endpoints.
- No blocking functional issues identified during these checks.
- Independent verification was performed after GitHub Copilot Chat-assisted implementation.
- Existing CodeZero development records remain unchanged.
