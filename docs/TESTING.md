# Testing

## Phase 2 verification (historical results)

| Command | Result |
| --- | --- |
| `npm test` | **Developer independently verified:** 31 passed, 0 failed, 0 skipped, including isolated MongoDB integration tests. |
| `npm test -w frontend` | **Developer independently verified:** 7 passed, 0 failed, 0 skipped, including bearer Authorization header regression. |
| `npm run build -w frontend` | **Developer independently verified:** successful; 48 modules transformed in 703 ms. |

## Phase 3 verification

| Command | Result |
| --- | --- |
| `npm test` | **CodeZero-run:** 36 passed, 0 failed, 0 skipped. The isolated MongoDB admin and ticket integration suites ran against the validated test database. |
| `npm test -w frontend` | **CodeZero-run:** 8 passed, 0 failed, 0 skipped, including ticket bearer Authorization coverage. |
| `npm run build -w frontend` | **CodeZero-run:** successful; 52 modules transformed. |

Backend output includes the existing non-blocking Mongoose deprecation
warning for `findOneAndUpdate()`'s `new` option.

Phase 3 automated coverage exercises ticket input validation, 401/403 access,
employee owner scoping and cross-owner 404 behavior, staff ticket visibility,
server-assigned creator/initial status/null assignee, field allowlists,
content editing, role-specific status transitions, duplicate-ID index
enforcement, concurrent ticket creation with distinct IDs, and concurrent
status updates where only one conflicting transition succeeds. The test
connects only after validating `MONGODB_TEST_URI`, checks the connected DB
name, and cleans up only IDs created by the test. The browser had not been
independently/manual tested for Phase 3 when this historical note was written.
That statement was superseded by the later independent Phase 3 browser
verification recorded below.

Frontend automation covers the shared API client's ticket bearer header.
There are no automated React component integration tests in the existing
frontend setup.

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
- Phase 8 replaces the remaining application `new` option in
  `findOneAndUpdate()` with `returnDocument: 'after'`; the final Phase 8 test
  run did not emit this deprecation warning.
- Existing administrators cannot be demoted/deactivated through the app;
  emergency recovery is an operator procedure. See `docs/DECISIONS.md`.

## Phase 3 independent verification and status correction

| Command | Result |
| --- | --- |
| `npm test` | **Developer independently verified:** 36 passed, 0 failed, 0 skipped, including isolated MongoDB integration tests. |
| `npm test -w frontend` | **Developer independently verified:** 13 passed, 0 failed, 0 skipped, including five new status selection regression tests. |
| `npm run build -w frontend` | **Developer independently verified:** successful; 53 modules transformed in 1.36 seconds. |

The backend suite was independently verified before the frontend status
correction. No backend source files changed during the correction.

Independent browser testing identified a status submission issue where the
dropdown displayed a valid transition but submitted an empty status value
unless the selection was explicitly changed.

- Added regression coverage for untouched default selections, explicit valid
  selections, invalid selections, previously selected but unavailable
  statuses, and empty transition lists.
- Verified employee ticket creation, viewing, content editing, ownership
  restrictions, and status change restrictions.
- Verified support-agent ticket visibility and permitted status transitions.
- Verified support-manager resolution, reopening of resolved tickets, and
  ticket closure.
- Confirmed that closed tickets cannot transition to another status under
  the current business rules.
- Verified administrator ticket visibility and continued access to existing
  user-management functionality.

CodeZero prepared the correction plan, but implementation was completed
manually with ChatGPT assistance due to CodeZero's daily tool-call limit.

The frontend regression tests exercise the status selection helper rather
than a mounted React component. Browser behavior was verified separately
by the developer. Existing Mongoose deprecation warnings and the absence
of automated React component integration tests remain non-blocking
limitations.

## Phase 4 verification

| Command | Result |
| --- | --- |
| `npm test` | **CodeZero-run:** 37 passed, 0 failed, 0 skipped, including isolated MongoDB integration tests. |
| `npm test -w frontend` | **CodeZero-run:** 16 passed, 0 failed, 0 skipped. |
| `npm run build -w frontend` | **CodeZero-run:** successful; 55 modules transformed. |

Phase 4 backend integration coverage exercised authorized and rejected
assignment, eligible-agent filtering, inactive and ineligible assignees,
support-agent visibility and permissions, creator edits, lifecycle transitions
and terminal closure, activity event contents and ordering, stale-version
rejection, concurrent assignment/status changes, legacy tickets without
version/history fields, assignment of legacy in-progress/pending tickets, and
concurrent ticket-ID uniqueness. The suite validated and used the isolated
`MONGODB_TEST_URI`; all created test records were cleaned up by ID.

Frontend automation covers the shared API client's explicit bearer token,
status-selection regression, and role-aware lifecycle transition helper. The
project still has no automated mounted React component or browser integration
tests. At the time of CodeZero's implementation verification, no manual
Phase 4 browser verification had yet been completed; the subsequent
independent developer verification is recorded below.

## Independent Phase 4 developer verification

| Command | Result |
| --- | --- |
| `npm test` | **Developer independently verified:** 37 passed, 0 failed, 0 skipped. |
| `npm test -w frontend` | **Developer independently verified:** 16 passed, 0 failed, 0 skipped. |
| `npm run build -w frontend` | **Developer independently verified:** successful; 55 modules transformed in 654 ms. |

The developer also completed all 28 manual browser checklist checks. Verified
workflows included employee ticket creation, editing, ownership restrictions,
and activity history; manager assignment and automatic status transition;
assigned-agent access and permitted lifecycle transitions; administrator user
management, reopening, and reassignment; removal of the previous assignee's
access and access for the new assignee; resolution, closure, and terminal
closed-state restrictions; and continued access to Phase 3 tickets.

The existing Mongoose deprecation warning remains non-blocking. These results
are independent developer verification and are distinct from the earlier
CodeZero-run implementation checks above. Automated React component/browser
integration tests remain absent.

## Phase 5 verification

| Command | Result |
| --- | --- |
| `npm test` | **CodeZero-run:** 49 passed, 0 failed, 0 skipped, including isolated MongoDB SLA integration tests. |
| `npm test -w frontend` | **CodeZero-run:** 20 passed, 0 failed, 0 skipped. |
| `npm run build -w frontend` | **CodeZero-run:** successful; 58 modules transformed in 1.79 seconds. |
| `git diff --check` | **CodeZero-run:** passed. |

Phase 5 backend coverage includes insert-only policy initialization and
preservation of configured values, administrator authorization and versioned
policy updates, duration validation, deadline calculation from the captured
priority snapshot, late first responses and resolutions recorded before a
monitor run, breach deadline versus detection timestamps, repeated monitor
deduplication, concurrent monitor/status mutations, reopening with preserved
response and previous resolution history, and legacy ticket compatibility.
Tests use the existing isolated `MONGODB_TEST_URI`; no development database
was used. Frontend tests cover legacy SLA availability, status indicators,
reopened-cycle display, and explicit bearer-token calls. The automated test
setup has no mounted React component integration tests.

## Independent Phase 5 developer verification

| Command | Result |
| --- | --- |
| `npm test` | **Developer independently verified:** 49 passed, 0 failed, 0 skipped; 5,313.3987 ms. |
| `npm test -w frontend` | **Developer independently verified:** 20 passed, 0 failed, 0 skipped; 323.9178 ms. |
| `npm run build -w frontend` | **Developer independently verified:** successful; 58 modules transformed in 2.77 seconds. |

The developer reported successful manual browser verification of:

- Administrator policy management and persistence, temporary Urgent targets
  of 1-minute response and 2-minute resolution, restoration to 30/240
  minutes, and new tickets using the restored policy.
- Ticket creation with the expected snapshot/deadlines; scheduler-detected
  response/resolution breaches; escalation and system activity; and no
  duplicate escalations on repeated monitoring runs.
- Priority edits preserving deadlines; late responses/resolutions retaining
  breach records while recording completion; reopening adding a resolution
  cycle without resetting first-response data; and a reopened-cycle breach
  increasing escalation count from two to three.
- Closure retaining SLA records and preventing reopening; on-time response
  and resolution displaying Met without escalation; legacy tickets remaining
  accessible with SLA tracking unavailable; and employee denial from the
  administrator policy page.

These are the developer's reported checks, not CodeZero-run browser tests.
No additional manual scenarios or exhaustive source inspection are claimed.
The existing Mongoose `new` option deprecation warning remains non-blocking.

Business rules: the first `assigned → in_progress` transition is the first
response; the initial resolution clock starts at ticket creation; deadlines
use elapsed UTC calendar time and the policy snapshot for the ticket's
original priority. Later priority or policy edits do not change existing
deadlines. Pending status and reassignment do not pause clocks. Reopening adds
only a new resolution cycle, retaining first-response data and earlier
resolution and escalation history. The in-process monitor defaults to 60
seconds and accepts 1,000–3,600,000 ms. System-generated breach/escalation
events are persisted atomically with the ticket mutation and have no user
actor. Legacy tickets without SLA data remain usable and are not backfilled.

The existing Mongoose deprecation warning for the `new` option in an
administrator-management `findOneAndUpdate()` remains non-blocking. The
monitor is process-local rather than a distributed scheduler; multiple
backend processes can independently scan and race safely through conditional
single-document writes, but scheduling is not coordinated across them. SLA
deadlines use elapsed calendar time, not business hours, and first response is
the first `assigned → in_progress` status transition because comments are not
implemented in Phase 5. Mounted React component integration tests are not part
of the current frontend test setup.

## Phase 6 verification

| Command | Result |
| --- | --- |
| `npm test` | **CodeZero-run:** 59 passed, 0 failed, 0 skipped; 11,280.6187 ms. |
| `npm test -w frontend` | **CodeZero-run:** 23 passed, 0 failed, 0 skipped; 370.9538 ms. |
| `npm run build -w frontend` | **CodeZero-run:** successful; 62 modules transformed in 4.89 seconds. |
| `git diff --check` | **CodeZero-run:** passed. |

Phase 6 backend automated coverage includes comment creation and strict
validation, protected-field rejection, employee ownership and internal-note
privacy, comment pagination, closed-ticket rejection, assignment notifications,
notification access after reassignment and role changes, inactive-account
handling, notification ownership, read idempotence, unread counts, and
dispatcher interval/overlap/shutdown/recovery. The isolated integration test
injects a notification storage failure after comment persistence, verifies the
comment API remains successful, and confirms pending intent retry and
recipient/event duplicate prevention. SLA integration tests verify one
logical notification per recipient for response and resolution breaches,
repeated monitor idempotence, and a distinct reopened resolution-cycle event.
Phase 6 Mongo-backed tests use database names derived from the configured
isolated `MONGODB_TEST_URI`; they do not clear or write to the development
database.

Frontend automation covers internal-note role/status control logic, safe
notification ticket paths, and explicit bearer-token handling for comment and
notification API calls. There are no mounted React component integration or
browser end-to-end tests. At the end of CodeZero implementation, no independent developer verification or manual
browser testing has been reported for Phase 6.

Remaining limitations: the dispatcher is process-local; standalone MongoDB
cannot atomically write a ticket/comment and a separate notification; source
intents support retry but notifications may be delayed after partial failure.
A ticket close may race after the comment endpoint's open-status check but
before the separate comment insert. Failed intents have no dead-letter
workflow, notification rows have no automatic retention, and no external
notification transport is included. Historical SLA limitations remain:
elapsed calendar-time deadlines, the `assigned → in_progress` first-response
proxy, and no mounted React component integration tests.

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

## Phase 7 verification

| Command/check | Result |
| --- | --- |
| `npm test` | **Copilot-run:** 64 passed, 0 failed, 0 skipped. |
| `npm test -w frontend` | **Copilot-run:** 26 passed, 0 failed, 0 skipped. |
| `npm run build -w frontend` | **Copilot-run:** successful; 63 modules transformed in 1.08 seconds. |
| Runtime endpoint probes | **Copilot-run:** `GET /api/dashboard`, `GET /api/tickets?page=1&limit=5`, and `GET /api/tickets/filter-options` each returned HTTP 200 with the expected response shape against an isolated test database. |
| `git diff --check` | **Copilot-run:** passed. |

The first full backend run exposed cross-test contamination because the ticket
integration test shared a database with other concurrently running tests. The
ticket test now uses and drops a distinct per-run test database; the complete
backend suite then passed. The test database was validated as distinct from the
development database.

The existing frontend setup has no mounted React
component integration tests. Ticket search is an escaped substring match and
ordinary B-tree indexes do not accelerate arbitrary substring matching. List
counts and result retrieval use separate queries and are not a transactional
point-in-time snapshot. Existing non-blocking Mongoose deprecation warnings
for `findOneAndUpdate()`'s `new` option remain.

### Phase 7 independent developer verification

| Command/check | Result |
| --- | --- |
| `npm test` | 64 passed, 0 failed, 0 skipped. |
| `npm test -w frontend` | 26 passed, 0 failed, 0 skipped. |
| `npm run build -w frontend` | Successful; 63 modules transformed in 981 ms. |
| `git diff --check` | Passed after documentation whitespace correction. |

Manual browser verification:

- Employee: personal dashboard metrics, ticket visibility, search and combined filters passed.
- Support agent: assigned-ticket metrics, SLA summaries, reassignment visibility, search and priority sorting passed.
- Support manager: system-wide metrics, workload, SLA analytics, attention tickets and assignee filters passed.
- Administrator: system-wide analytics, user counts, filters and existing administration workflows passed.
- Recent ticket links and notification navigation were verified.

The ticket integration test cleanup was manually strengthened to verify
the connected database name before dropping the isolated test database.
All 64 backend tests passed again after this correction.

Manual results are based on developer-reported browser checks.
Multi-page pagination was covered by backend tests, not browser testing.
No additional Copilot session was used for independent verification.

Final safety correction: Both ticket and dashboard integration test database cleanup guards were strengthened. The complete backend suite subsequently passed all 64 tests, with zero failures or skips.

## Phase 8 verification

| Command/check | Result |
| --- | --- |
| `npm test` in `backend` | **Copilot-run:** 77 passed, 0 failed, 0 skipped. MongoDB-backed tests ran against validated isolated test databases. |
| `npm test` in `frontend` | **Copilot-run:** 28 passed, 0 failed, 0 skipped. |
| `npm run build` in `frontend` | **Copilot-run:** successful; 65 modules transformed in 3.29 seconds. |
| `git diff --check` | **Copilot-run:** passed. |

Phase 8 backend coverage verifies administrator-only audit access; successful
login, failed login, public registration, admin user create/role/activation
changes, ticket create/content/assignment/reassignment/status/reopen/closure,
public comments/internal notes, SLA policy updates, and system-generated SLA
breach/escalation events. Tests assert previous/new values, omission of
credentials and sensitive text, pending-intent survival after audit insert
failure, retry deduplication after record insertion but failed intent cleanup,
safe filters and pagination, deterministic ordering, concurrency conflicts,
and authentication responses when audit persistence fails. Unit tests cover
bounded dispatcher processing, no overlap, recovery after failure, environment
validation, readiness, bounded startup cleanup, idempotent shutdown, and
unknown-role rejection. Frontend tests verify audit query encoding and labels.

Mongo-backed Phase 8 integration tests validate the configured test URI
against the development URI, connect to a distinct per-run audit database,
assert the actual connected database name before cleanup, and do not drop a
database. Existing ticket/dashboard suites that drop per-run databases verify
the connected name matches their explicit isolated target and differs from
the development database before doing so.

### Phase 8 limitations and verification boundary

- Source-document intents and their primary writes are atomic where supported,
  but standalone MongoDB cannot atomically commit those writes with separate
  audit records. Successful primary mutations remain successful on audit
  persistence failure; intents are retried by a process-local dispatcher.
- Authentication audit writes are best-effort because no source-document
  mutation exists for an atomic intent. Authentication responses are
  deliberately unchanged when audit persistence fails.
- Dispatchers have no cross-process scheduler lease, dead-letter workflow, or
  automatic audit retention. Unique event keys and conditional cleanup make
  concurrent attempts idempotent, but audit events can be delayed during
  outages. Audit count and page queries are not a transactional snapshot.
- The frontend test runner has no mounted React component/browser integration
  suite. Independent developer verification and manual browser checks have since been completed, as documented below.

Recommended manual browser checks: sign in as an administrator and confirm
the audit page loads, action/resource/actor/resource/date filters work, paging
retains the chosen filters, details show safe prior/next values, and loading,
empty, and error states render. Confirm audit navigation is absent for the
employee, support-agent, and support-manager roles, and direct access to
`/admin/audit-logs` is denied for each. Exercise a ticket update, assignment,
status transition, user role/status change, comment/internal note, and SLA
policy edit; verify audit entries without any ticket descriptions, comment
bodies, internal-note content, credentials, or tokens. Check `/api/health`
remains live while `/api/ready` changes with database readiness, and send
SIGINT/SIGTERM during idle and active background processing.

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
