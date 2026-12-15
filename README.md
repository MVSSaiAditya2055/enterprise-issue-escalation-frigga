# ResolveNow Service Desk

ResolveNow is an incrementally developed MERN service desk application. The current implementation includes employee registration/login, JWT-protected profile access, backend role-based access control, administrator user management, support account provisioning, and core ticket creation, listing, retrieval, editing, and status changes.

The API returns a consistent JSON error response for unknown `/api` endpoints. The frontend displays safe, actionable messages when a request cannot reach the server or receives an invalid response. Profile restoration preserves the saved token on network/server failures and clears it only when the API confirms the session is unauthorized.

Administrators can list and search users, provision support agent/manager accounts, update non-admin roles, and activate/deactivate non-admin accounts. Initial administrator setup uses an interactive CLI; passwords are entered without echo. Existing administrator accounts cannot be demoted or deactivated through the application. Employees see only their own tickets; support agents, managers, and administrators can access the shared ticket queue, with status actions limited by role.

Ticket assignment, activity history, SLA monitoring, escalation, comments, notifications, advanced search, analytics, audit logging, and ticket deletion are not implemented.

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
- Run frontend API client tests with `npm test -w frontend`.
- Build the frontend with `npm run build -w frontend`.
- Check API availability at `GET http://localhost:4000/api/health`.

The API endpoints, response shapes, and role permissions are documented in [docs/API-REFERENCE.md](./docs/API-REFERENCE.md). See the [feature map](./docs/FEATURE-MAP.md), [architecture decisions](./docs/DECISIONS.md), [development log](./docs/DEVELOPMENT-LOG.md), and [testing notes](./docs/TESTING.md) for implementation status and verification. Actual CodeZero-assisted activities are recorded in [docs/CODEZERO-ACTIVITY-LOG.md](./docs/CODEZERO-ACTIVITY-LOG.md).

Phase 2 was independently verified by the developer, and Phase 3 automated verification is recorded in [docs/TESTING.md](./docs/TESTING.md). The current ticket UI has API-client tests but no automated React component integration tests. Backend test output includes a Mongoose deprecation warning for `findOneAndUpdate`'s `new` option. The administrator immutability policy and remaining ticket scope are documented above and in [docs/DECISIONS.md](./docs/DECISIONS.md).
