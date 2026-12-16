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

## Phase 3 — core ticket management

- Added the Ticket schema with public random identifiers, creator and nullable
  assignee references, controlled initial status, timestamps, and explicit
  unique/listing indexes.
- Mounted authenticated ticket endpoints for creation, paginated listing,
  detail, content edits, and role-limited status changes. Ticket ownership is
  server-derived; employee data access is owner-scoped; protected fields are
  excluded from write allowlists.
- Added collision retries backed by the unique identifier index and atomic
  status transition conditions, compatible with standalone MongoDB.
- Added responsive ticket list/create/detail/edit pages, navigation for each
  role, and explicit bearer token passing for ticket API calls.
- Added validator and isolated MongoDB integration coverage for validation,
  ownership and role boundaries, protected fields, identifier uniqueness and
  concurrent creation, plus concurrent status transitions. The frontend API
  client has a ticket bearer-header test; React component integration tests
  are not part of the current test setup.
- Verification results are recorded in `docs/TESTING.md`; browser/manual
  testing is not claimed unless separately reported.
- Assignment, history, SLA, escalation, comments, notifications, advanced
 search, analytics, audit logging, and deletion remain out of scope.

## Phase 3 — ticket status selection correction

- Independent browser testing identified a mismatch between the displayed
  status selection and the value submitted to the ticket status API.
- Root cause: `TicketDetailPage` displayed the first available status while
  `nextStatus` remained empty until an explicit selection was made.
- CodeZero prepared an approved correction plan but could not execute it
  because its daily tool-call limit was exhausted. The developer implemented
  the correction manually with ChatGPT assistance.
- Added `frontend/src/utils/ticketStatus.js` to resolve default selections
  and reject invalid or unavailable status values.
- Updated `TicketDetailPage` to use the same resolved value for dropdown
  display and API submission, reset selections when loading tickets, and
  prevent submission without a valid status.
- Added five focused regression tests in
  `frontend/test/ticketStatus.test.js` covering default, explicit, invalid,
  unavailable, and empty status selections.
- `npm test -w frontend` was independently run by the developer: 13 passed,
  0 failed, 0 skipped.
- `npm run build -w frontend` was independently run by the developer:
  successful, 53 modules transformed in 1.36 seconds.
- Manual browser verification confirmed agent and manager status transition
  behavior, including manager-only reopening of resolved tickets among
  these two roles and the terminal nature of closed tickets.
- Remaining non-blocking limitations: Mongoose `new` option deprecation
  warnings and no automated React component integration tests.

No backend APIs, role permissions, schemas, dependencies, or environment
configuration changed during this correction.

## Phase 4 — ticket assignment and activity history

- Added manager/administrator-only eligible-agent listing and ticket
  assignment/reassignment APIs. Assignment validates active support-agent
  accounts and records the assignment, reassignment, and status changes.
- Extended the ticket lifecycle with `assigned` and `pending`. Agents can
  access assigned and self-created tickets, but can use support status
  transitions only on tickets currently assigned to them. Creator content
  edits remain available to agents on their own tickets.
- Added embedded server-authored activity events for ticket creation, content
  changes, assignment/reassignment, status changes, reopening, and closure.
  Ticket fields, version increments, and activity entries update atomically
  using a version compare-and-swap compatible with standalone MongoDB.
- Preserved legacy records with absent activity/version fields. They return
  empty history and version 0 without fabricated events; an initial mutation
  sets a version and appends only the new activity. Unassigned legacy
  `in_progress` and `pending` tickets can be assigned.
- Added responsive assignment controls, eligible-agent pagination,
  assignee details, support-agent queue labeling, lifecycle-aware status
  choices, and chronological activity display. Protected API calls explicitly
  pass the `AuthContext` token.
- Expanded isolated MongoDB tests for assignment roles and eligibility,
  deactivated agents, visibility/edit/status rules, lifecycle transitions,
  history contents, stale versions, concurrency, legacy documents, and
  collision-safe concurrent ticket creation. Added frontend lifecycle
  transition tests; the existing Node test runner still has no React component
  renderer.
- CodeZero-run verification: `npm test` passed 37 tests with 0 failures and
  0 skips; `npm test -w frontend` passed 16 tests with 0 failures and 0 skips;
  `npm run build -w frontend` succeeded with 55 modules transformed.
- At the time of this implementation entry, manual browser verification had
  not yet been completed. The developer's later independent verification is
  recorded below.

## Independent Phase 4 developer verification

- The developer independently ran `npm test`: 37 passed, 0 failed, 0 skipped;
  `npm test -w frontend`: 16 passed, 0 failed, 0 skipped; and
  `npm run build -w frontend`: successful, 55 modules transformed in 654 ms.
- All 28 manual browser checklist checks passed. Employee creation/editing,
  ownership restrictions, and activity history; manager assignment and
  automatic status transition; assigned-agent visibility and lifecycle
  permissions; administrator user management, reopening, and reassignment;
  access changes after reassignment; resolution/closure and terminal closed
  state; and compatibility with existing Phase 3 tickets were verified.
- The existing Mongoose deprecation warning remains non-blocking. These are
  independent developer results, separate from the CodeZero-run checks above.

## Phase 5 — SLA monitoring and escalation

- Added persistent, unique priority SLA policies with safe insert-only default
  initialization, administrator-only version-checked policy editing, and
  validation that limits durations to positive whole minutes.
- New tickets capture the original priority policy and UTC response and
  resolution deadlines. Priority or policy changes do not revise existing
  ticket snapshots; pending status and reassignment do not pause or reset
  clocks.
- Added per-cycle resolution tracking. The first assigned-to-in-progress
  transition records first response; reopening starts only a new resolution
  cycle and preserves response data and prior cycles/escalations.
- Added a configurable in-process monitor with a 60-second default and
  1,000–3,600,000 ms bounds. It starts after database/index/policy setup,
  coalesces overlapping runs, logs failures, and stops cleanly while awaiting
  active monitoring.
- Breaches store the actual deadline separately from detection time.
  Version-conditional single-document writes atomically persist each breach,
  escalation, system activity, and version increment. Late responses and
  resolutions are detected during their status mutation, not left for a later
  scheduler pass. System activity has no fabricated actor.
- Added administrator policy management, SLA deadline/breach/escalation
  indicators on tickets, and system-event labels in the activity timeline.
  Legacy tickets remain available without fabricated SLA timestamps.
- Added tests for defaults and policy safety/authorization, deadline snapshots,
  late response and resolution, monitoring idempotence, concurrent status and
  monitor updates, reopening cycles, legacy tickets, and frontend indicators.
- CodeZero-run verification: backend `npm test` passed 49 tests with 0
  failures and 0 skips; frontend `npm test -w frontend` passed 20 tests with
  0 failures and 0 skips; `npm run build -w frontend` succeeded with 58
  modules transformed in 1.79 seconds. The configured isolated MongoDB test
  database was used. `git diff --check` passed.
- At implementation time, independent developer or manual browser verification
  had not yet been reported; the subsequent results are recorded below. The
  existing Mongoose `new` option deprecation warning remains non-blocking.
- No commit, merge, push, or deployment was performed.

## Independent Phase 5 developer verification

- The developer independently ran `npm test`: 49 passed, 0 failed, 0 skipped
  in 5,313.3987 ms; `npm test -w frontend`: 20 passed, 0 failed, 0 skipped
  in 323.9178 ms; and `npm run build -w frontend`: successful, 58 modules
  transformed in 2.77 seconds.
- The developer manually verified administrator SLA policy editing and
  persistence, the temporary 1/2-minute Urgent targets and restoration to
  30/240 minutes, ticket snapshots/deadlines, scheduler breach detection,
  escalation/system activity, and repeated-run deduplication.
- The developer also verified priority edits preserve deadlines; late
  response/resolution timestamps and breaches; reopening preserving response
  state while adding a resolution cycle; escalation count increasing from
  two to three for a reopened-cycle breach; closure retaining SLA records and
  remaining terminal; on-time completion showing Met without escalation;
  legacy ticket availability with SLA tracking unavailable; and employee
  denial from administrator policy management.
- This is independent developer verification, separate from the CodeZero-run
  results above. It covers the reported checks only; no exhaustive source
  inspection or unreported browser scenarios are claimed. Mounted React
  component integration tests are absent. The process-local scheduler,
  elapsed-calendar-time clocks, and status-transition first-response proxy
  remain limitations.

## Phase 6 — comments and in-app notifications

- Added a separate, indexed `TicketComment` collection with server-derived
  authorship/time, strict 5,000-character input validation, stable
  chronological pagination, public/internal visibility, and closed-ticket
  read-only behavior.
- Enforced employee ownership and public-only responses, current support-agent
  assignment/creator access, and manager/administrator access on the backend.
  Internal note content is excluded from employee APIs, notification messages,
  ticket activities, and unread counts.
- Added persistent per-user notifications for assignment/reassignment, status
  changes, public comments, internal notes, and SLA escalations, including
  documented recipient rules, current-access checks, actor suppression, and
  stable recipient/event deduplication.
- Added durable notification intents beside their source ticket activity or
  comment. Delivery rechecks the current ticket and active user records,
  idempotently upserts notifications, clears successful intents, and retries
  pending intents after partial storage failures without misreporting a
  successful primary ticket/comment write.
- Added authenticated paginated notification listing, unread counts,
  individual idempotent read, and bulk read endpoints. Added a 30-second
  configurable, non-overlapping process-local dispatcher that starts after
  database/index/policy initialization and drains active work on shutdown.
- Added React comment display/submission with staff-only internal-note
  controls, notification navigation and unread badge, a paginated
  notification page, read controls, protected ticket navigation, and
  non-overlapping periodic refresh. All new protected API calls pass the
  existing bearer token.
- **CodeZero-run verification:** `npm test` passed 59 tests with 0 failures
  and 0 skips in 11,280.6187 ms; `npm test -w frontend` passed 23 tests with
  0 failures and 0 skips in 370.9538 ms; `npm run build -w frontend`
  succeeded with 62 modules transformed in 4.89 seconds.
  Mongo-backed Phase 6 and SLA tests used database names derived from the
  configured isolated test URI. `git diff --check` passed.
- **Verification boundary:** At the end of CodeZero implementation, no independent developer verification or manual
  browser testing has been reported for Phase 6. The existing frontend setup
  has no mounted React component integration tests.
- **Known limitations:** Standalone MongoDB cannot atomically commit the
  ticket/comment and a separate notification document. Source intents allow
  retry and avoid API failures after a committed primary operation, but
  notifications can be delayed. A close/comment race can admit a comment
  after its open-ticket check. The dispatcher is process-local; permanent
  failures remain pending without a dead-letter workflow; notification
  records have no automatic retention policy. No external delivery,
  distributed coordination, or cross-document transaction was added.
- No commit, merge, push, deployment, or Phase 7 work was performed.

### Phase 6 - Independent developer verification

- Backend: 59/59 tests passed in 6052.09 ms.
- Frontend: 23/23 tests passed in 289.4715 ms.
- Total: 82 passed, 0 failed, 0 skipped.
- Production build: 62 modules transformed in 1.41 seconds.
- Git diff whitespace check passed.

Manual browser verification completed successfully for:
- Employee public comment creation and persistence.
- Assignment notifications and actor exclusion.
- Support agent public comments and internal notes.
- Employee internal-note privacy.
- Individual and bulk notification read operations.
- Reassignment notifications and former assignee access revocation.
- SLA escalation notifications without reported duplicates.
- Closed-ticket comment restrictions and closure notifications.

The Urgent SLA policy was restored to 30 response
and 240 resolution minutes after testing.

Manual results are based on developer-reported browser checks.
Existing Mongoose deprecation warnings remain non-blocking.
Previously documented architectural and testing limitations remain.
No additional CodeZero session was used for independent verification.

## Phase 7 — dashboards, ticket search, and analytics

- Added role-scoped dashboard summaries, bounded activity/attention feeds,
  workload and administrator user counts, and response/resolution SLA
  obligation analytics.
- Added ticket search, validated filters, severity sorting, deterministic
  pagination, and role-safe filter options; updated the dashboard and ticket
  list interfaces for all supported roles.
- Kept active-ticket counts consistent across roles (`open`, `assigned`,
  `in_progress`, `pending`) while reporting pending as a subset.
- Classified response obligations and each resolution cycle independently
  using stored SLA snapshots and deadlines. Approaching windows use the final
  25% of the original duration, capped at 24 hours; the four completion/
  outstanding states are mutually exclusive, and completed compliance is
  unavailable when there are no completed obligations.
- Explicitly materialized MongoDB ObjectIds in aggregation scopes and reused
  the role visibility rules for ordinary queries. Dashboard detail lookups
  reapply the current visibility scope.
- Added indexes, API and regression tests, and updated the API reference,
  feature map, decisions, README, and testing notes.
- Isolated the ticket API integration test in a per-run database after the
  full suite exposed cross-test database contamination.

Verification results are recorded in `docs/TESTING.md` and the separate
`docs/COPILOT-ACTIVITY-LOG.md`. No Phase 8 work was performed.

### Phase 7 independent verification and corrections

- Independently verified all 64 backend and 26 frontend tests.
- Successfully built the frontend: 63 modules in 981 ms.
- Completed manual browser verification across all four roles.
- Strengthened the isolated ticket test database cleanup guard.
- Reran the complete backend suite successfully after the correction.
- Corrected documentation placement and trailing whitespace.
- Updated verification records without changing earlier phase attribution.
- No additional Copilot session was used.

Final safety correction: Both ticket and dashboard integration test database cleanup guards were strengthened. The complete backend suite subsequently passed all 64 tests, with zero failures or skips.

## Phase 8 — audit logging and operational reliability

- Added an allowlisted immutable audit-record model, unique event keys,
  timestamp/action/resource/actor indexes, safe paginated read service, and an
  administrator-only `GET /api/admin/audit-logs` endpoint.
- Persisted audit intents atomically with ticket activities/versioned writes,
  comment creation, user creation/updates, SLA policy versioned updates, and
  automated SLA breach/escalation ticket writes. Added bounded non-overlapping
  dispatch with duplicate confirmation and conditional removal of only the
  completed intent.
- Added authentication success/failure audit events. Failed-login values are
  generic; persistence failure remains best-effort so authentication response
  behavior is unchanged.
- Added an administrator audit-log page with action/resource/actor/resource ID
  and UTC date filters, deterministic pagination, safe details, loading/error/
  empty states, and responsive layout.
- Validated critical environment settings before startup; added a separate
  readiness endpoint; bounded startup cleanup and idempotent SIGINT/SIGTERM
  draining; added allowlisted structured operational logging; preserved the
  existing liveness contract and SLA/notification workers.
- Rejected unsupported ticket roles, clear stale ticket-list results on
  request failure, and replaced the deprecated Mongoose `new` option with
  `returnDocument: 'after'`.
- Added focused unit and isolated MongoDB integration coverage for audit
  privacy, access, event generation, previous/new values, retries,
  deduplication, persistence failure, concurrent ticket mutations, system SLA
  events, startup/shutdown, readiness, and frontend query helpers.
- Updated the README and Phase 8 sections in the API reference, feature map,
  decisions, testing notes, and this log. Historical CodeZero activity remains
  unchanged; Phase 8 is recorded in the separate Copilot activity log.

Audit records are separate documents from source operations. Source intents
share the source-document atomic mutation, but standalone MongoDB cannot
commit the source mutation and audit record together. Authentication events
have no durable source intent and are best-effort. No transaction, replica
set, external infrastructure, distributed dispatcher lock, or automatic
retention was added. Automated results are recorded in `docs/TESTING.md`;
independent developer and manual browser verification are not claimed.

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
