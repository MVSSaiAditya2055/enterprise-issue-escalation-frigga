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
