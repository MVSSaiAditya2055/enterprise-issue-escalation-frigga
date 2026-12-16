# Development Decision Log

## Initial baseline

- **Architecture:** Start with a modular MERN monolith, as selected before development. Keep routes, controllers, services (to be added with domain features), middleware, models, and UI pages separable so a later service split does not require coupling the modules.
- **Service discovery:** Defer Eureka and the microservice split. This honors the MERN-only constraint for the initial baseline; revisit discovery when the service boundaries and deployment topology are defined.
- **Public registration:** Create only `employee` accounts. Privileged roles are created or granted only through authorized administration workflows, never by trusting a public client-supplied role.
- **Authentication:** Hash passwords with bcryptjs (bcrypt algorithm) and issue short-lived JWTs. Password hashes are excluded from normal model queries and never included in API responses.
- **Implementation language:** Use JavaScript for both Node/Express and React to keep the initial code straightforward and consistent.
- **Dependency baseline:** Use patched MongoDB and React Router releases; Node.js 20.19+ is required by the selected Mongoose release. The API's development watch mode uses Node's built-in watcher to avoid a separate watcher dependency.
- **Incremental delivery:** Phase 1 covered foundation and account access; Phase 2 added role/user administration; Phase 3 added core ticket operations; Phase 4 adds ticket assignment and activity history. Notifications, SLAs, escalation, comments, search, analytics, full system audit logging, and ticket deletion remain later-phase work and are not represented as implemented.

## Phase 2 — role administration

- **Role enforcement:** Authenticate first, then authorize using the current database-loaded user role. JWT role claims are not the authority for ongoing access decisions.
- **Administrator lockout policy:** Application APIs never demote or deactivate an existing administrator. Promotion from a non-admin account is an atomic conditional update requiring that account to be active. This monotonic policy avoids unsafe count-then-update checks and MongoDB transaction requirements on standalone development MongoDB.
- **Trade-off and recovery:** Application-managed administrator accounts cannot be revoked through these endpoints. Emergency recovery after compromise or mistaken promotion requires an operator action directly in MongoDB; database edits are outside the application invariant.
- **Initial administrator:** Use a one-time interactive CLI with hidden password input. It creates a bootstrap-marked account protected by a unique partial index, so competing bootstrap attempts cannot both claim the marker.
- **Testing isolation:** Database-backed tests use a distinct `MONGODB_TEST_URI` database name, refuse unverifiable configuration, and delete only records created by the test run. They never drop a database.

## Phase 3 — core tickets

- **Public identifier:** Use 80 cryptographically random bits encoded as
  sixteen Crockford-base32 characters after the `RN-` prefix. A unique
  `ticketId` index is the concurrency authority; retry only collisions on
  that index, with a bounded attempt count. Avoid counters, transactions, and
  replica-set-only features so ticket creation works on standalone MongoDB.
- **Index lifecycle:** Explicitly create only the ticket unique and listing
  indexes after connecting and before the server begins listening. Do not
  rely on automatic Mongoose index creation or modify unrelated indexes.
- **Ownership and visibility:** Derive `createdBy` from the authenticated
  database user and scope employee list/detail/edit queries directly in
  MongoDB. Return the same 404 for nonexistent and another employee's ticket
  to avoid confirming ticket existence. Support roles share the ticket queue
  until assignment is implemented.
- **Protected writes:** Creation accepts content fields only and always sets
  status to `open` and assignee to `null`. Generic editing accepts title,
  description, category, and priority only. A dedicated status endpoint
  applies role-specific transitions atomically against allowed prior states.
- **Lifecycle:** Status values are `open`, `in_progress`, `resolved`, and
  `closed`. Agents can advance open → in progress → resolved. Managers and
  administrators can also reopen resolved tickets or close them. Concurrent
  stale transitions return 409; no transition history is recorded in this
  phase.
- **Pagination:** Use bounded offset pagination with stable descending
  `(createdAt, _id)` ordering and reject unsafe page/offset values. MongoDB
  count and page reads are not a transactional snapshot, so concurrent ticket
  creation can shift page boundaries.
- **Scope:** Assignment, activity history, SLA, escalation, comments,
  notifications, search, analytics, audit logging, and deletion remain
  explicitly out of scope.

## Phase 4 — assignment and activity history

- **Assignment authority:** Only administrators and support managers may
  assign/reassign tickets. The chosen assignee must be an active user with the
  `support_agent` role at assignment time. Deactivated users cannot use
  existing tokens; managers/admins can reassign their tickets. User and ticket
  documents are separate, so standalone MongoDB cannot atomically coordinate
  a simultaneous account deactivation and ticket assignment.
- **Agent access:** Support agents can view tickets assigned to them and
  tickets they created. They can edit content on either, but their status
  transitions require current assignment. Employees remain creator-scoped;
  managers and administrators retain full ticket visibility.
- **Lifecycle:** New tickets open unassigned. Assignment makes an active
  ticket `assigned`; reassignment resets it to `assigned`, including
  unassigned legacy `in_progress` and `pending` tickets. Agents can advance
  assigned tickets to in-progress, then pending/resolved, and pending tickets
  back to in-progress or resolved. Managers/admins can reopen resolved
  tickets or close them. Closed is terminal.
- **Atomic history:** Activity is embedded in the ticket document. Each
  mutation compares the supplied `expectedVersion`, changes ticket fields,
  appends backend-generated events, and increments Mongoose's `__v` in one
  conditional single-document update. A stale submission receives **409**;
  no transaction or replica set is required.
- **Legacy compatibility:** Missing `__v` is treated as version 0 and matched
  as either zero or absent during the first mutation. A missing activity array
  is exposed as empty; no earlier history is invented. Subsequent mutations
  append only events that actually occur after this phase is deployed.
- **Indexing and scale:** Keep the existing unique public-ID and listing
  indexes; add assignee-plus-created-time ordering for agent queue reads.
  Activity remains embedded for atomicity and simplicity; long-term history
  growth may require a separately designed retention or archival policy.

## Phase 5 — SLA monitoring and escalation

- **Persistent policy:** Store one policy for each existing priority
  (`low`, `medium`, `high`, `urgent`) with durations in whole minutes. Defaults
  are low 1,440/4,320, medium 480/2,880, high 120/1,440, and urgent 30/240
  (response/resolution). A unique priority index prevents duplicates.
  Startup uses insert-only defaults so administrator edits survive restarts;
  policy updates are administrator-only and version-checked.
- **Snapshot and clocks:** A ticket captures its policy values, policy
  version, and priority at creation. Both deadlines are UTC timestamps based
  on elapsed calendar time from creation. Later changes to ticket priority
  or policy do not silently revise existing deadlines. Pending status and
  reassignment do not pause or reset timers.
- **Response and resolution meaning:** The first `assigned → in_progress`
  transition records the first response. The initial resolution cycle starts
  at ticket creation. Reopening a resolved ticket appends a new resolution
  cycle using the captured resolution duration; response deadline, first
  response, response breach, and previous resolution cycles/escalations are
  preserved. Each resolution breach is keyed to its cycle.
- **Breach and escalation:** Store the actual SLA deadline separately from
  `detectedAt` and `escalatedAt`. A late response/resolution checks its
  deadline during the status mutation and appends the breach, escalation, and
  system activity with the status change atomically, so it cannot be missed
  between monitor runs. The monitor detects other overdue open/active tickets.
  Escalation is informational: it does not change ticket priority, assignee,
  or lifecycle. Duplicate breach/escalation entries are prevented through
  conditional single-document writes.
- **System activity:** Automated events use `actorType: system` and no actor
  reference. Existing human activity records remain valid. No administrator
  or other synthetic user is created to represent the scheduler.
- **Scheduler and concurrency:** Start the in-process monitor only after a
  successful MongoDB connection, index setup, and policy initialization. The
  interval defaults to 60 seconds and accepts 1–60 minutes. Runs within one
  process do not overlap; failures are logged, and shutdown clears the timer
  and waits for active work. Breach, escalation, activity, and `__v`
  increments use one conditional ticket update, compatible with standalone
  MongoDB. User-visible ticket mutations use the existing `expectedVersion`
  compare-and-swap, so stale client submissions return 409.
- **Legacy and limitations:** Tickets without an SLA snapshot remain usable
  and report SLA tracking as unavailable. No historical SLA deadlines,
  first responses, or breaches are fabricated. The scheduler is in-process,
  so separate application processes each monitor their own work; no
  distributed scheduler/lease is introduced. Very long embedded histories
  remain subject to MongoDB document-size limits.

## Phase 6 — comments and in-app notifications

- **Separate comment storage:** Store comments in their own collection rather
  than extending the embedded activity array. This keeps frequently growing
  authored content out of ticket documents and supports bounded chronological
  reads. Comments are immutable in this phase, capped at 5,000 characters,
  timestamped and attributed by the server, and unavailable for creation
  after ticket closure. Closed tickets remain readable.
- **Comment authorization and privacy:** Reuse the current ticket ACL:
  employees may see/create public comments only on their own tickets; agents
  may access their assigned or created tickets; managers and administrators
  may access the queue. Only support roles may create or receive internal
  notes. Employee queries explicitly filter to public comments, and internal
  note content is not placed in activity or notification payloads. The backend
  remains authoritative even when the UI hides the internal-note control.
- **Closed-ticket race:** Comment creation checks ticket visibility and status,
  then inserts a separate comment document. Without a standalone-MongoDB
  cross-document transaction, a close operation can race between that check
  and insertion. A comment request that passed the open-ticket check may
  therefore complete as the ticket closes; this limitation is documented
  rather than adding replica-set or distributed transaction requirements.
- **Notification recipient policy:** Assignment/reassignment goes to the
  ticket creator and new assignee; status changes and public comments go to
  the creator and current assignee; internal notes go to active support users
  currently authorized for the ticket; SLA breach/escalation goes to the
  creator, current assignee, and active managers/administrators with access.
  Actors are excluded from their own assignment, status, and comment events.
  Recipients are deduplicated. Former assignees are not sent reassignment
  notices. The complete event matrix and message contract are in
  `docs/API-REFERENCE.md`.
- **Current authorization:** Notification list, unread-count, and read
  operations join each recipient's records to current ticket state. Internal
  notes are always hidden from employee-role accounts. Delayed dispatch
  reloads source ticket/comment and active user records before delivery;
  role changes, reassignment, and account deactivation are therefore reflected
  instead of trusting eligibility captured when the event was created.
- **Standalone-MongoDB consistency:** Ticket intents are embedded in the
  same atomic ticket activity/version mutation; comment intents are inserted
  with their comment. Notifications are separate records and use a unique
  `(recipient, eventKey)` index plus upsert. If a primary ticket/comment write
  succeeds but notification persistence fails, its intent remains pending
  and the API still reports the committed primary operation as successful.
  A periodic scan retries partial failures; retries reuse existing rows, and
  successful intents are removed from ticket/comment documents to bound
  accumulated delivery metadata. No cross-document atomicity is claimed.
- **SLA event identity:** A response breach and its escalation are one
  `sla_escalated` logical event per recipient. Resolution event keys include
  their resolution cycle number, allowing a reopened cycle to generate a
  distinct event without duplicating previous cycles. Unique recipient/event
  records make dispatcher retries idempotent.
- **Dispatcher lifecycle:** The process-local dispatcher defaults to 30
  seconds and accepts `NOTIFICATION_DISPATCH_INTERVAL_MS` values from 1,000
  through 3,600,000 ms. It starts after connection, indexes, and default SLA
  policy initialization, triggers an initial scan, coalesces overlapping
  process-local runs, logs errors for retry, and drains active work at
  shutdown. It has no distributed lock, external delivery provider, or
  dead-letter queue.
- **Retention and limitations:** Successfully dispatched intents are removed,
  but notification records have no automatic expiry/cleanup policy and can
  grow over time. Permanently failing intents remain pending and are retried
  and logged; operational dead-letter/reconciliation tooling is not included.
  API reads revalidate access, so old notification rows do not become visible
  merely because they were created before a role change or reassignment.

## Phase 7 — dashboards, ticket search, and analytics

- **Authorization-first analytics:** Dashboard and ticket-list aggregations
  begin with the same role-scoped ticket visibility rules as ordinary queries.
  Aggregation predicates materialize authenticated IDs as BSON ObjectIds
  explicitly because Mongoose does not cast aggregation stages. Administrator
  user summaries return role/status counts only; support-agent names are
  joined only for manager/administrator workload views.
- **Bounded search and listing:** Ticket search is case-insensitive literal
  substring matching over the public ID, title, and description, with
  metacharacters escaped and input limited to 100 characters. Existing
  authorization scopes and server-side pagination apply before results are
  returned. A text index was not introduced because it would change substring
  matching semantics. New update-date indexes support the requested
  deterministic update-time sorts; no combinatorial filter indexes were
  added.
- **Active ticket meaning:** Across all roles, active includes `open`,
  `assigned`, `in_progress`, and `pending`. Pending is also shown as a
  separately labeled subset, not subtracted from active totals.
- **SLA obligation accounting:** Response is one obligation per tracked
  ticket; resolution is one obligation per stored cycle, including reopened
  cycles. Completed-on-time, completed-late, outstanding-pending, and
  outstanding-overdue are mutually exclusive states. Compliance is
  completed-on-time divided by all completed obligations and is unavailable
  when the completed denominator is zero. Legacy records without snapshots
  do not enter the compliance denominator.
- **Approaching SLA window:** The approaching period starts in the final 25%
  of the original applicable policy duration, capped at 24 hours. Response
  and resolution calculations use their respective stored snapshot durations
  and deadlines; current policy edits do not rewrite historical obligations.
- **Dashboard bounds:** Recent ticket lists and event metadata are bounded.
  Activity output excludes change payloads and comment bodies; internal notes
  are not searched or included in analytics. Breach-ticket counts are
  distinct per ticket even when multiple resolution cycles or escalation
  events exist.

## Phase 8 — audit logging and operational reliability

- **Audit intent and record shape:** Persist immutable, allowlisted audit
  records with a unique event key, enumerated action/resource types, actor
  type and optional actor ID, resource ID, server timestamp, outcome, safe
  before/after values, changed field names, and constrained context. Do not
  store credentials, password hashes, JWTs, request bodies, raw failed-login
  identifiers, ticket descriptions, comment bodies, or internal-note text.
  Content changes expose field names only; role/status/priority/assignee and
  SLA policy changes may include allowlisted values.
- **Atomic source intent:** Ticket intents share the existing optimistic
  version-checked ticket document update; comment intents are inserted with
  their comment; user and policy intents are appended in their conditional
  source-document updates. Stable event keys, unique insert-only audit
  records, duplicate confirmation, and event-key-conditional cleanup make
  retries safe without overwriting concurrent pending intents. A successful
  primary write is never reported as failed solely because audit persistence
  or cleanup failed.
- **Standalone MongoDB boundary:** A source mutation and its separate audit
  record cannot be committed together without a transaction. The source
  intent is durable when co-located with the source write, and a process-local
  dispatcher eventually retries while the source and database remain
  available. Authentication has no co-located source mutation; its direct
  audit insert is best-effort and must not alter login success/failure
  responses. Delayed or missing authentication audit records are an explicit
  limitation. No replica set, transaction, distributed lock, external
  infrastructure, dead-letter queue, or automatic retention is introduced.
- **Admin audit access:** Expose only paginated, filtered reads to active
  administrators. Events sort by `(occurredAt desc, _id desc)`; supported
  query paths have explicit indexes and offset pagination is capped. There
  are no application create/update/delete endpoints. Counts and record pages
  are separate MongoDB reads, not a transactional snapshot.
- **Startup and worker lifecycle:** Validate required environment settings,
  connect MongoDB, initialize required indexes and seed missing SLA policies
  before HTTP listen. Startup failures clean up with bounded waits.
  SIGINT/SIGTERM shutdown is idempotent and bounded; readiness becomes false
  before draining HTTP work, workers, and the database. Structured logs
  whitelist safe context and reduce errors to safe metadata. Existing SLA and
  notification workers remain process-local, non-overlapping, and recover on
  later runs after transient failures. Across processes, audit event-key
  uniqueness and conditional cleanup prevent duplicate persisted events, but
  there is no centralized scheduler.
- **Security corrections:** Ticket visibility rejects unknown authenticated
  roles instead of returning an unrestricted filter. Ticket-list request
  errors clear stale rows and pagination state while existing query
  cancellation, filtering, and page behavior remain intact. Replace the
  deprecated Mongoose `new: true` option with `returnDocument: 'after'`.
- **Health contract:** Preserve `GET /api/health` as liveness. Add
  `GET /api/ready` as a separate readiness check that requires completed
  initialization, active server readiness, and an open MongoDB connection.
