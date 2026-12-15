# Development Log

## Authentication and API foundation hardening

- Added an API-scoped not-found response in `backend/src/app.js`, routed through
  the existing error middleware.
- Added a Supertest regression in `backend/test/app.test.js` for the JSON 404
  contract.
- Guarded `/auth/me` state restoration and token cleanup in
  `frontend/src/context/AuthContext.jsx` so only the request matching the
  current stored token can update or clear auth state.
- Updated `frontend/src/api/client.js` to present stable errors for network
  failures and invalid/non-JSON responses, attach HTTP status to response
  errors, and retain API-provided JSON error messages.
- Restricted auth cleanup to 401 responses while preserving mounted-request,
  stored-token ownership, and final loading-state guards.
- Added Node built-in API-client tests and an `npm test` script in
  `frontend/test/apiClient.test.js` and `frontend/package.json`.
- Updated API, feature, and project documentation to reflect the implemented
  behavior.

No dependencies, environment configuration, schemas, or authentication
endpoints changed.

## Phase 2 — RBAC and administrator user management

- Added reusable role authorization and protected administrator user APIs for
  list, detail, support-account creation, and role/status updates.
- Kept public registration employee-only and mapped all management responses
  to safe user fields.
- Made administrator updates immutable through the API. Promotion requires
  `isActive: true` in the same atomic database update; the API rejects a
  combined promotion/deactivation request.
- Added the initial administrator CLI with interactive name/email prompts and
  hidden password input, plus a unique partial bootstrap marker index.
- Added an isolated MongoDB test URI guard and backend unit/integration tests.
- Added role-aware front-end routes, access-denied messaging, role-specific
  informational landing copy, and an administrator user-management page.
- Updated API, feature, decision, testing, setup, and CodeZero activity docs.

The Mongo-backed API test was skipped in this environment because no isolated
`MONGODB_TEST_URI` was configured; the automated results are recorded in
`docs/TESTING.md`. No ticket workflow was added.
