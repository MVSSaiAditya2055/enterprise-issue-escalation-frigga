# Testing

## Current verification

| Command | Result |
| --- | --- |
| `npm test` | Passed: 6 backend tests, including the unknown API JSON 404. |
| `npm test -w frontend` | Passed: 6 API-client tests for successful JSON, API error status/message, missing error payload with status, network rejection without status, non-JSON status, and malformed JSON status. |
| `npm run build -w frontend` | Passed: Vite production build completed. |

## Coverage and limitations

- Backend tests use Supertest but do not exercise successful authentication
  against a live MongoDB instance.
- Frontend tests target the API client with mocked fetch responses. The auth
  request race and 401-only cleanup guards were reviewed in `AuthContext`,
  but do not yet have a mounted React integration test.
- No end-to-end browser or deployment tests are included.
