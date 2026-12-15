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

The initial CodeZero test run skipped the Mongo-backed API suite because no
isolated `MONGODB_TEST_URI` was configured. The developer later configured an
isolated test database and independently ran the complete Phase 2 test suite;
the final results are in `docs/TESTING.md`. No ticket workflow was added.

## Phase 2 input and bootstrap hardening

- Made registration, login, and support-account validators reject null,
  arrays, and non-object input without destructuring errors.
- Enforced bcrypt's 72-byte UTF-8 limit for newly created passwords; login
  validation remains compatible with existing passwords.
- Hardened admin pagination against non-string values, unsafe integers, and
  unsafe offsets. Malformed JSON now returns the standard 400 API error.
- Added an explicitly named bootstrap marker index helper and invoke it before
  initial administrator creation, independent of automatic Mongoose index
  creation; it does not drop or modify other indexes.
- Verified that Mongo tests connect to the validated test URI/database and
  delete only IDs created by their run.
- Added focused regressions for body shapes, password byte length, pagination,
  malformed JSON, database URI selection, and index creation options.

`npm test` passed 21 backend tests with one isolated Mongo integration suite
skipped; `npm test -w frontend` passed all 6 tests; `npm run build -w frontend`
completed with 48 modules transformed. The MongoDB suite was skipped because
no isolated `MONGODB_TEST_URI` was configured.

## Administrator UI authentication correction

- Independent browser testing reported successful administrator login but
  failed account loading with “Authentication is required”.
- Root cause: admin list, update, and support-account creation requests did
  not pass the bearer token already held in `AuthContext` to `apiRequest`.
- Updated `AdminUsersPage` to pass the context token to list and update calls
  and track it in the `loadUsers` callback dependencies. Updated
  `AdminUserForm` to pass the same token to support-account creation.
- Added a focused API-client test for the Authorization bearer header. The
  existing setup has no React component test renderer, so component wiring is
  additionally verified by source inspection.
- `npm test` was independently run by the developer: 31 passed, 0 failed,
  0 skipped, including isolated MongoDB integration tests.
- `npm test -w frontend` was independently run by the developer: 7 passed,
  0 failed, 0 skipped. The bearer-token regression is included.
- `npm run build -w frontend` was independently run by the developer:
  successful, 48 modules transformed in 703 ms.
- Manual verification confirmed hidden-password initial-admin provisioning,
  duplicate-bootstrap refusal, admin login/listing, support role provisioning,
  role/status changes, admin modification restrictions, role-specific
  dashboards/access denial, the bearer-token correction, and blocked login
  for deactivated accounts.
- Remaining non-blocking limitations: Mongoose `new` option deprecation
  warnings, no automated React component integration tests, and app-level
  immutability of administrator role/status (operator MongoDB recovery only).
