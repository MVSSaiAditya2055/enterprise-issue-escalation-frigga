# Testing

## Current verification

| Command | Result |
| --- | --- |
| `npm test` | **Developer independently verified:** 31 passed, 0 failed, 0 skipped, including isolated MongoDB integration tests. |
| `npm test -w frontend` | **Developer independently verified:** 7 passed, 0 failed, 0 skipped, including bearer Authorization header regression. |
| `npm run build -w frontend` | **Developer independently verified:** successful; 48 modules transformed in 703 ms. |

## Coverage and limitations

- Backend unit tests cover role middleware (401/403/allowed), admin payload
  validation for null/array bodies, UTF-8 bcrypt byte boundaries, unchanged
  login validation, forbidden combined promotion/deactivation, strict query
  types and safe pagination offsets, malformed JSON responses, test database
  isolation checks, explicit bootstrap-index options, and existing Phase 1
  responses.
- MongoDB-backed tests cover admin access, support account provisioning, safe
  responses, promotion, atomic promotion/deactivation race, administrator
  immutability, deactivation of old tokens, public employee-only registration,
  and bootstrap marker uniqueness. They validate the test URI against the
  development URI before connecting, assert the connected database name, and
  clean up only recorded test-created IDs. This run verified that suite against
  the configured isolated `MONGODB_TEST_URI`.
- Frontend tests target the API client with mocked fetch responses. The auth
  request race and 401-only cleanup guards were reviewed in `AuthContext`,
  but there is no mounted React integration test.
- Administrator list/update/provision components are verified by source
  inspection plus the API client's bearer-header regression. Independent
  browser verification confirmed administrator listing and management after
  correcting the missing bearer token.
- Role route and administrator UI workflows, bootstrap password masking, and
  bootstrap refusal after an existing administrator require manual
  verification; the developer manually verified these flows, including
  support-agent/manager provisioning, role/status updates, admin protection,
  dashboards/access-denied handling, and rejection of deactivated accounts at
  login.
- No automated React component integration tests or end-to-end browser test
  suite are included.
- Backend tests emit non-blocking Mongoose deprecation warnings: `new` in
  `findOneAndUpdate()` is deprecated in favor of `returnDocument: 'after'`.
- Existing administrators cannot be demoted/deactivated through the app;
  emergency recovery is an operator procedure. See `docs/DECISIONS.md`.
