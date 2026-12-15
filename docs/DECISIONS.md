# Development Decision Log

## Initial baseline

- **Architecture:** Start with a modular MERN monolith, as selected before development. Keep routes, controllers, services (to be added with domain features), middleware, models, and UI pages separable so a later service split does not require coupling the modules.
- **Service discovery:** Defer Eureka and the microservice split. This honors the MERN-only constraint for the initial baseline; revisit discovery when the service boundaries and deployment topology are defined.
- **Public registration:** Create only `employee` accounts. Privileged roles are created or granted only through authorized administration workflows, never by trusting a public client-supplied role.
- **Authentication:** Hash passwords with bcryptjs (bcrypt algorithm) and issue short-lived JWTs. Password hashes are excluded from normal model queries and never included in API responses.
- **Implementation language:** Use JavaScript for both Node/Express and React to keep the initial code straightforward and consistent.
- **Dependency baseline:** Use patched MongoDB and React Router releases; Node.js 20.19+ is required by the selected Mongoose release. The API's development watch mode uses Node's built-in watcher to avoid a separate watcher dependency.
- **Incremental delivery:** Phase 1 covered foundation and account access; Phase 2 added role/user administration; Phase 3 now provides core ticket operations. Assignment, notifications, SLAs, audit history, and ticket-driven analytics remain later-phase work and are not represented as implemented.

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
