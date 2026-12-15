# Testing

## Current verification

| Command | Result |
| --- | --- |
| `npm test` | Phase 2: 14 passed, 1 MongoDB-backed admin API suite skipped because `MONGODB_TEST_URI` was not configured. Phase 1 backend tests remain included. |
| `npm test -w frontend` | Passed: 6 API-client tests for successful JSON, API error status/message, missing error payload with status, network rejection without status, non-JSON status, and malformed JSON status. |
| `npm run build -w frontend` | Passed: Vite production build completed with 48 modules transformed. |

## Coverage and limitations

- Backend unit tests cover role middleware (401/403/allowed), admin payload
  validation, forbidden combined promotion/deactivation, filter validation,
  test database isolation checks, and existing Phase 1 responses.
- MongoDB-backed tests cover admin access, support account provisioning, safe
  responses, promotion, atomic promotion/deactivation race, administrator
  immutability, deactivation of old tokens, public employee-only registration,
  and bootstrap marker uniqueness. They run only with a verified separate
  `MONGODB_TEST_URI`; they were skipped in the current run.
- Frontend tests target the API client with mocked fetch responses. The auth
  request race and 401-only cleanup guards were reviewed in `AuthContext`,
  but there is no mounted React integration test.
- Role route and administrator UI workflows, bootstrap password masking, and
  bootstrap refusal after an existing administrator require manual
  verification in a browser/interactive terminal.
- No end-to-end browser or deployment tests are included. Automated results
  are CodeZero-run and have not yet been independently verified by the
  developer.
