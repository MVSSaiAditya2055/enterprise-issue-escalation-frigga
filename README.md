# ResolveNow Service Desk

ResolveNow is being developed incrementally as a MERN application. The current baseline includes employee registration, login, JWT-protected profile access, and a responsive signed-in landing page. Ticket workflows and privileged role operations are not implemented yet.

The API returns a consistent JSON error response for unknown `/api` endpoints. The frontend displays safe, actionable messages when a request cannot reach the server or receives an invalid response. Profile restoration preserves the saved token on network/server failures and clears it only when the API confirms the session is unauthorized.

Administrators can provision support accounts and manage non-administrator users. Initial administrator setup uses an interactive CLI; existing administrator accounts cannot be demoted or deactivated through the application. Ticket workflows are not implemented yet.

## Requirements

- Node.js 20.19 or newer
- npm
- MongoDB (local or hosted)

## Run locally

1. Copy `.env.example` to `.env`.
2. Set `JWT_SECRET` to a private random value of at least 32 characters and configure `MONGODB_URI`. To run MongoDB-backed tests, uncomment and configure `MONGODB_TEST_URI` with a separate database name.
3. Install dependencies with `npm install`.
4. Start the API and React development server with `npm run dev`.
5. To provision the initial administrator, run `npm run provision-admin -w backend` in an interactive terminal and follow the hidden-password prompt.
6. Open `http://localhost:5173`. The API listens on `http://localhost:4000`.

Do not commit `.env` or use the example JWT secret outside local setup. Use HTTPS and a deployment-specific secret in hosted environments.
The bootstrap command accepts no credentials as command-line arguments and displays no password characters. It is intended only for the first administrator; use an administrator account afterward to provision support roles.

## Verify

- Run backend tests with `npm test`.
- Run frontend API client tests with `npm test -w frontend`.
- Build the frontend with `npm run build -w frontend`.
- Check API availability at `GET http://localhost:4000/api/health`.

The API endpoints, response shapes, and role permissions are documented in [docs/API-REFERENCE.md](./docs/API-REFERENCE.md). See the [feature map](./docs/FEATURE-MAP.md), [architecture decisions](./docs/DECISIONS.md), [development log](./docs/DEVELOPMENT-LOG.md), and [testing notes](./docs/TESTING.md) for implementation status and verification. Actual CodeZero-assisted activities are recorded in [docs/CODEZERO-ACTIVITY-LOG.md](./docs/CODEZERO-ACTIVITY-LOG.md).
