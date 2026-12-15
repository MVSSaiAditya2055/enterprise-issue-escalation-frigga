# Development Decision Log

## Initial baseline

- **Architecture:** Start with a modular MERN monolith, as selected before development. Keep routes, controllers, services (to be added with domain features), middleware, models, and UI pages separable so a later service split does not require coupling the modules.
- **Service discovery:** Defer Eureka and the microservice split. This honors the MERN-only constraint for the initial baseline; revisit discovery when the service boundaries and deployment topology are defined.
- **Public registration:** Create only `employee` accounts. Privileged roles are created or granted only through authorized administration workflows, never by trusting a public client-supplied role.
- **Authentication:** Hash passwords with bcryptjs (bcrypt algorithm) and issue short-lived JWTs. Password hashes are excluded from normal model queries and never included in API responses.
- **Implementation language:** Use JavaScript for both Node/Express and React to keep the initial code straightforward and consistent.
- **Dependency baseline:** Use patched MongoDB and React Router releases; Node.js 20.19+ is required by the selected Mongoose release. The API's development watch mode uses Node's built-in watcher to avoid a separate watcher dependency.
- **Incremental delivery:** Phase 1 covers foundation and account access. Ticket lifecycle, assignments, notifications, SLAs, audit history, and dashboards are planned follow-on phases and are not represented as implemented.

## Phase 2 — role administration

- **Role enforcement:** Authenticate first, then authorize using the current database-loaded user role. JWT role claims are not the authority for ongoing access decisions.
- **Administrator lockout policy:** Application APIs never demote or deactivate an existing administrator. Promotion from a non-admin account is an atomic conditional update requiring that account to be active. This monotonic policy avoids unsafe count-then-update checks and MongoDB transaction requirements on standalone development MongoDB.
- **Trade-off and recovery:** Application-managed administrator accounts cannot be revoked through these endpoints. Emergency recovery after compromise or mistaken promotion requires an operator action directly in MongoDB; database edits are outside the application invariant.
- **Initial administrator:** Use a one-time interactive CLI with hidden password input. It creates a bootstrap-marked account protected by a unique partial index, so competing bootstrap attempts cannot both claim the marker.
- **Testing isolation:** Database-backed tests use a distinct `MONGODB_TEST_URI` database name, refuse unverifiable configuration, and delete only records created by the test run. They never drop a database.
