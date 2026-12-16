# CodeZero Activity Log

CodeZero assistance ended after Phase 6 because the organisation allowance was exhausted; Phase 7 and subsequent GitHub Copilot-assisted work are recorded separately in [COPILOT-ACTIVITY-LOG.md](./COPILOT-ACTIVITY-LOG.md).

## Authentication and API foundation hardening

- **Objective:** Fix the API JSON 404, stale `/auth/me` token cleanup, and
  frontend handling of network and non-JSON API responses; preserve sessions
  during transient profile-lookup failures.
- **CodeZero assistance:** Inspected the existing API, auth context, client,
  and tests; proposed the minimal implementation and verification plan; then
  implemented the approved changes and focused tests.
- **Files affected:** `backend/src/app.js`, `backend/test/app.test.js`,
  `frontend/src/context/AuthContext.jsx`, `frontend/src/api/client.js`,
  `frontend/test/apiClient.test.js`, and `frontend/package.json`, plus
  corresponding project documentation.
- **CodeZero-run verification:** Reviewed the middleware order and token
  ownership guard; ran `npm test` (6 backend tests passed),
  `npm test -w frontend` (6 frontend API-client tests passed), and
  `npm run build -w frontend` (Vite build passed).
- **Outcome:** The API returns JSON for unknown API routes, stale profile
  requests cannot clear a different current token, and API-client failures
  surface stable messages with HTTP status metadata when a response exists.
  Auth cleanup is limited to 401; the React auth guards have no automated
  integration test yet.

## Auth cleanup correction

- **Objective:** Retain the stored token after a network or server error from
  `/auth/me`, while clearing it after a 401.
- **CodeZero assistance:** Updated API error status metadata, the auth context
  cleanup condition, focused API-client assertions, and verification notes.
- **CodeZero-run verification:** Ran `npm test -w frontend`, `npm test`, and
  `npm run build -w frontend`; results are recorded in `docs/TESTING.md`.
- **Outcome:** Response errors carry their HTTP status, network errors do not,
  and only a current mounted lookup returning 401 clears auth. A mounted React
  integration test is still absent.

## Phase 2 — RBAC and user administration

- **Objective:** Add server-enforced roles, administrator user management,
  secure initial-admin provisioning, and a role-aware administration UI while
  retaining the Phase 1 implementation.
- **CodeZero assistance:** Inspected the existing auth/model/frontend
  architecture, implemented the approved no-transaction administrator
  immutability policy, RBAC APIs, bootstrap CLI, frontend screens, isolated DB
  tests, and documentation.
- **Verification status:** CodeZero ran the repository test and build
  commands. The backend admin API suite is conditional on a separate
  `MONGODB_TEST_URI` and was skipped in the initial run when it was not
  configured. The developer later ran it successfully against the isolated
  test database; see the independent verification report below.
- **Developer verification:** Completed after implementation; results are
  summarized below and in `docs/TESTING.md`.

## Phase 2 hardening — validation and database isolation

- **Objective:** Harden null/malformed request validation, bcrypt byte limits,
  pagination bounds, explicit bootstrap index creation, and test-database
  isolation without changing Phase 1 or RBAC.
- **CodeZero assistance:** Added focused validator, malformed-JSON, model-index,
  and URI-isolation regressions; updated implementation and docs.
- **CodeZero-run verification:** `npm test` passed 21 backend tests with the
  MongoDB-backed suite skipped because no isolated `MONGODB_TEST_URI` was
  configured; `npm test -w frontend` passed 6 tests; and
  `npm run build -w frontend` completed with 48 modules transformed.
- **Developer verification:** The developer later ran the full backend suite
  with isolated MongoDB integration enabled; see the independent report below.

## Administrator UI authentication correction

- **Reported issue and root cause:** Independent browser testing found that
  administrator login succeeded but the user page received an authentication
  error. `AdminUsersPage` and `AdminUserForm` omitted the context JWT from
  their calls to the existing API client.
- **CodeZero assistance:** Passed the current `AuthContext` token to user-list,
  user-update, and support-account creation calls; included it in the list
  callback dependencies; added a bearer-header regression assertion.
- **CodeZero-run verification:** `npm test` passed 31 backend tests including
  the isolated MongoDB admin suite; `npm test -w frontend` passed 7 tests;
  `npm run build -w frontend` succeeded with 48 modules transformed.
- **Developer independent verification:** The developer confirmed successful
  admin listing and management after the fix; all manual checks and complete
  independent command results are listed in `docs/TESTING.md`.
- **Remaining limitations:** No automated React component integration
  coverage; existing admin accounts are immutable through the app; backend
  tests report the Mongoose `new` option deprecation warning.

## Independent Phase 2 verification report

- **Reported by:** Developer, after personally running the Phase 2 checks and
  browser workflows.
- **Automated results:** `npm test` — 31 passed, 0 failed, 0 skipped, including
  isolated MongoDB integration tests; `npm test -w frontend` — 7 passed,
  0 failed, 0 skipped; `npm run build -w frontend` — successful, 48 modules
  transformed in 703 ms.
- **Manual results:** Initial administrator bootstrap with hidden password,
  duplicate-bootstrap refusal, administrator login and listing, support
  manager/agent creation, role/status changes, administrator restrictions,
  dashboards and non-admin denial, bearer-token fix, and blocked login for
  deactivated accounts were confirmed.
- **Limitations:** Mongoose deprecation warnings, no automated React
  component integration tests, and immutable administrator role/status via
  application APIs remain documented.

## Phase 3 — core ticket management

- **Objective:** Implement core ticket creation, role- and ownership-scoped
  access, safe editing, status transitions, and responsive authenticated UI
  without adding excluded later-phase workflows.
- **CodeZero assistance:** Inspected the existing MERN architecture and
  policies; implemented the ticket model/indexes, API, validation, owner
  scoping, collision-safe IDs, atomic transitions, frontend pages/navigation,
  bearer-token regression, tests, and documentation.
- **CodeZero-run verification:** `npm test` — 36 passed, 0 failed, 0 skipped,
  including isolated MongoDB ticket integration; `npm test -w frontend` —
  8 passed, 0 failed, 0 skipped; `npm run build -w frontend` — successful,
  52 modules transformed.
- **Manual verification:** No Phase 3 browser verification is claimed in this
  log.
- **Limitations:** The current frontend setup does not include automated React
  component integration tests. Assignment, history, SLA, escalation,
  comments, notifications, search, analytics, audit logging, and deletion
  remain out of scope.

## Phase 3 — ticket status selection correction

- **Reported issue and root cause:** Independent browser testing found that
  support agents could not submit status changes because the dropdown
  displayed a default transition while the submitted state remained empty.
- **CodeZero assistance:** Inspected the issue and prepared an approved
  correction plan covering consistent status selection, submission
  validation, regression tests, and documentation.
- **Execution limitation:** CodeZero could not execute the approved plan
  because its daily tool-call limit was exhausted. No source changes were
  made by CodeZero during this correction task.
- **Developer implementation:** Implemented the approved correction manually
  with ChatGPT assistance, preserving existing backend APIs, permissions,
  dependencies, and architecture.
- **Files affected:** `frontend/src/pages/TicketDetailPage.jsx`,
  `frontend/src/utils/ticketStatus.js`, and
  `frontend/test/ticketStatus.test.js`, plus corresponding documentation.
- **Outcome:** Dropdown display and API submission now use the same
  validated status selection. Empty and unavailable transitions are
  prevented from being submitted.

## Independent Phase 3 verification report

- **Reported by:** Developer, after personally running automated checks
  and browser workflows.
- **Automated results:** `npm test` — 36 passed, 0 failed, 0 skipped,
  including isolated MongoDB integration tests before the frontend
  correction; `npm test -w frontend` — 13 passed, 0 failed, 0 skipped
  after the correction; `npm run build -w frontend` — successful,
  53 modules transformed in 1.36 seconds.
- **Manual results:** Employee ticket creation, viewing, editing, ownership
  restrictions, staff ticket visibility, agent status transitions, manager
  reopening and closure, and continued administrator user-management
  functionality were verified.
- **Limitations:** No automated React component integration tests.
  Existing Mongoose deprecation warnings remain non-blocking.
  Closed tickets are terminal under the current business rules.

## Phase 4 — ticket assignment and activity history

- **Objective:** Extend the ticket workflow with controlled assignment,
  expanded status lifecycle, backend activity history, optimistic concurrency,
  and role-specific frontend controls without requiring MongoDB transactions.
- **CodeZero assistance:** Implemented the approved Phase 4 changes on the
  dedicated `code0/phase-4-ticket-assignment-activity` branch. Added
  eligible-agent and assignment APIs; support-agent ownership/assignment
  access rules; lifecycle and history mutations; single-document
  version-checked updates; legacy record compatibility; responsive assignment,
  activity, and status UI; focused tests; and cumulative documentation.
- **Files affected:** Backend ticket model, validation, service, controller,
  routes, and ticket tests; frontend ticket detail/list pages, styles,
  activity timeline, transition helper, and tests; README and existing API,
  feature-map, decision, development, and testing documents.
- **CodeZero-run verification:** `npm test` passed 37 tests with 0 failures
  and 0 skips; `npm test -w frontend` passed 16 tests with 0 failures and
  0 skips; `npm run build -w frontend` succeeded with 55 modules transformed.
  The backend integration suite used the configured isolated MongoDB test
  database. Existing Mongoose deprecation warnings remain in the unrelated
  administrator-management update path.
- **Outcome:** Ticket state changes and generated history entries share one
  atomic version-checked document update. Legacy tickets without history or
  version data remain usable, and closed tickets cannot be reopened.
- **Verification boundary:** Automated unit/integration tests and production
  build were run by CodeZero. Manual browser verification had not yet been
  completed at the time of this entry; subsequent independent developer
  results are recorded below. No commit, push, or merge was performed.

## Independent Phase 4 developer verification

- **Reported by:** Developer, after independently running the automated
  checks and completing the browser checklist. This verification is separate
  from the CodeZero-assisted implementation and CodeZero-run checks above.
- **Automated results:** `npm test` — 37 passed, 0 failed, 0 skipped;
  `npm test -w frontend` — 16 passed, 0 failed, 0 skipped;
  `npm run build -w frontend` — successful, 55 modules transformed in 654 ms.
- **Manual results:** All 28 checklist checks passed. The developer verified
  employee creation/editing/ownership/activity, manager assignment and status
  behavior, assigned-agent access and lifecycle transitions, administrator
  management/reopening/reassignment, old/new assignee access after
  reassignment, resolution and terminal closure, and compatibility with Phase
  3 tickets.
- **Note:** The existing Mongoose deprecation warning remains non-blocking.

## Phase 5 — SLA monitoring and escalation

- **Objective:** Add configurable priority-based SLA policies, ticket deadline
  snapshots, breach tracking/escalation, a lightweight backend monitor, and
  responsive admin/ticket UI without changing the existing MERN or standalone
  MongoDB architecture.
- **CodeZero assistance:** Inspected the existing ticket lifecycle, activity
  model, optimistic concurrency, startup flow, test isolation, and frontend
  request conventions. Implemented the approved policy API/model, SLA
  snapshots and per-reopen resolution cycles, conditional breach/escalation
  writes, monitor lifecycle/configuration, UI, tests, and cumulative docs.
- **Important business rules:** Deadlines use UTC elapsed calendar time from
  creation and the original priority policy snapshot; later priority/policy
  edits do not change existing deadlines. Pending and reassignment do not
  pause timers. A late first response or resolution is detected atomically
  during the status mutation. Reopening preserves response data and prior
  resolution/escalation history and adds only a resolution cycle.
- **Security and persistence:** SLA fields are server-managed. Administrator
  policy edits use expected-version checks. Breach, escalation, system
  activity, ticket state, and version updates use conditional single-document
  MongoDB writes. Automated activity uses a system actor type and null actor,
  not a fabricated user.
- **CodeZero-run verification:** `npm test` — 49 passed, 0 failed, 0 skipped;
  `npm test -w frontend` — 20 passed, 0 failed, 0 skipped;
  `npm run build -w frontend` — successful, 58 modules transformed in
  1.79 seconds; `git diff --check` — passed.
- **Verification boundary:** The results above are CodeZero-run checks. The
  developer later reported independent tests and selected manual browser
  workflows; these are recorded separately below. Existing Mongoose
  deprecation warning remains non-blocking.
- **Limitations:** Legacy tickets have no synthesized SLA data. The scheduler
  is process-local and has no distributed lease; conditional MongoDB writes
  prevent duplicate ticket events in races. No commit, merge, push, or
  deployment was performed.

## Independent Phase 5 developer verification

- **Reported by:** Developer, after independently running the automated
  checks and completing the listed browser workflows.
- **Automated results:** `npm test` — 49 passed, 0 failed, 0 skipped in
  5,313.3987 ms; `npm test -w frontend` — 20 passed, 0 failed, 0 skipped in
  323.9178 ms; `npm run build -w frontend` — successful, 58 modules
  transformed in 2.77 seconds.
- **Manual results reported:** Administrator policy management, persistence,
  temporary Urgent target change and restoration; correct ticket snapshots
  and deadlines; scheduler breach detection, escalation/system activity and
  duplicate prevention; priority edits preserving deadlines; late completion
  and reopening-cycle behavior; terminal closure; on-time Met indicators;
  legacy ticket behavior; and employee denial from SLA policy administration.
  The specific reopened-cycle escalation count increased from two to three.
- **Verification distinction:** These are developer-reported independent
  checks, not CodeZero-run browser tests. No exhaustive source inspection or
  browser scenarios beyond those reported are claimed.
- **Limitations:** Monitoring remains process-local, SLA clocks use elapsed
  calendar time, and first response is represented by the first
  `assigned → in_progress` status transition. The frontend test setup has no
  mounted React component integration tests. The Mongoose deprecation warning
  remains non-blocking.

## Phase 6 — comments and in-app notifications

- **Objective:** Add separately stored public/internal ticket comments,
  persistent user notifications, current-authorization enforcement, retryable
  delivery, and React integration without changing standalone MongoDB or
  introducing external services.
- **CodeZero assistance:** Implemented the approved Phase 6 backend models,
  validators, APIs, source-event intents, duplicate-safe dispatcher,
  notification recipient rules, frontend comment/notification screens,
  focused tests, and cumulative documentation.
- **Security and consistency:** Employee comment responses are public-only;
  internal notes are restricted on the backend and do not enter notification
  messages or activity. Notification reads revalidate ticket access under the
  current user role. Ticket intents share the atomic ticket/activity write;
  comment intents share the comment insert. Separate notification upserts are
  idempotent and retryable; they are not described as cross-document atomic.
- **CodeZero-run verification:** `npm test` passed 59 tests with 0 failures
  and 0 skips in 11,280.6187 ms; `npm test -w frontend` passed 23 tests with
  0 failures and 0 skips in 370.9538 ms; `npm run build -w frontend`
  succeeded with 62 modules transformed in 4.89 seconds. `git diff --check`
  passed.
- **Independent verification:** At the end of CodeZero implementation, no Phase 6 manual browser testing or
  independent developer verification is claimed.
- **Limitations:** The process-local dispatcher has no distributed lock or
  dead-letter queue. Notification records have no automatic retention policy.
  Separate MongoDB documents cannot be committed together; pending intents
  provide retry after partial failures. A concurrent ticket close can race
  between a comment's open-status check and comment insert. The frontend
  setup has no mounted React component integration tests.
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
