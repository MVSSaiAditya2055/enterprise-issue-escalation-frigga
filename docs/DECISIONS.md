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
