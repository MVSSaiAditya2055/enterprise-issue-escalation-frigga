# Development Decision Log

## Initial baseline

- **Architecture:** Start with a modular MERN monolith, as selected before development. Keep routes, controllers, services (to be added with domain features), middleware, models, and UI pages separable so a later service split does not require coupling the modules.
- **Service discovery:** Defer Eureka and the microservice split. This honors the MERN-only constraint for the initial baseline; revisit discovery when the service boundaries and deployment topology are defined.
- **Public registration:** Create only `employee` accounts. Administrator and support roles must be provisioned through a future protected administration workflow, never by trusting a client-supplied role.
- **Authentication:** Hash passwords with bcryptjs (bcrypt algorithm) and issue short-lived JWTs. Password hashes are excluded from normal model queries and never included in API responses.
- **Implementation language:** Use JavaScript for both Node/Express and React to keep the initial code straightforward and consistent.
- **Dependency baseline:** Use patched MongoDB and React Router releases; Node.js 20.19+ is required by the selected Mongoose release. The API's development watch mode uses Node's built-in watcher to avoid a separate watcher dependency.
- **Incremental delivery:** Phase 1 covers foundation and account access. Ticket lifecycle, assignments, notifications, SLAs, audit history, and dashboards are planned follow-on phases and are not represented as implemented.
