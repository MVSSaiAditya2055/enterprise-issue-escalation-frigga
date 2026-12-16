# Feature-to-File Map

| Feature | Files | Phase |
| --- | --- | --- |
| API bootstrap and MongoDB connection | `backend/src/server.js`, `backend/src/app.js`, `backend/src/config/database.js` | 1 - implemented |
| Consistent API errors and unknown-route JSON response | `backend/src/app.js`, `backend/src/middleware/errorHandler.js` | 1 - implemented |
| Public employee registration and login | `backend/src/controllers/authController.js`, `backend/src/routes/authRoutes.js`, `backend/src/models/User.js`, `backend/src/utils/validation.js` | 1 - implemented |
| JWT and active-account authorization | `backend/src/middleware/auth.js`, `backend/src/middleware/errorHandler.js` | 1 - implemented |
| React registration, login, protected landing page, and race-safe auth restoration | `frontend/src/App.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/components/AuthForm.jsx`, `frontend/src/pages/` | 1 - implemented |
| Frontend API requests and safe transport/response errors | `frontend/src/api/client.js`, `frontend/test/apiClient.test.js` | 1 - implemented |
| API contract and endpoint permissions | `docs/API-REFERENCE.md` | 1/2 - implemented |
| Architecture and security decisions | `docs/DECISIONS.md` | 1/2 - implemented |
| Backend RBAC and administrator account APIs | `backend/src/middleware/authorizeRoles.js`, `backend/src/routes/adminUserRoutes.js`, `backend/src/controllers/adminUserController.js`, `backend/src/services/adminUserService.js` | 2 - implemented |
| Initial administrator provisioning | `backend/src/scripts/bootstrapAdmin.js`, `backend/src/models/User.js` | 2 - implemented |
| Role-aware dashboards, protected admin navigation, and administrator user management | `frontend/src/App.jsx`, `frontend/src/pages/AccessDeniedPage.jsx`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/pages/AdminUsersPage.jsx`, `frontend/src/components/AdminUserForm.jsx` | 2 - implemented and manually verified |
| Development and independent test records | `docs/DEVELOPMENT-LOG.md`, `docs/TESTING.md` | 1/2 - current |
| CodeZero assistance and developer verification record | `docs/CODEZERO-ACTIVITY-LOG.md` | 1/2 - current |
| Ticket schema, unique public IDs, and MongoDB indexes | `backend/src/models/Ticket.js`, `backend/src/server.js`, `backend/src/services/ticketService.js` | 3 - implemented |
| Authenticated ticket API, role/ownership policies, validation, and lifecycle transitions | `backend/src/routes/ticketRoutes.js`, `backend/src/controllers/ticketController.js`, `backend/src/services/ticketService.js`, `backend/src/utils/validation.js` | 3/4 - implemented |
| Ticket assignment eligibility, version concurrency, backend activity history, and legacy compatibility | `backend/src/models/Ticket.js`, `backend/src/services/ticketService.js`, `backend/test/tickets.test.js` | 4 - implemented; independently verified |
| Ticket backend validation and isolated MongoDB integration coverage | `backend/test/ticketValidation.test.js`, `backend/test/tickets.test.js` | 3/4 - implemented; Phase 4 independently verified |
| Authenticated responsive ticket list, create, detail, edit, assignment, lifecycle, and activity UI | `frontend/src/pages/TicketListPage.jsx`, `frontend/src/pages/TicketCreatePage.jsx`, `frontend/src/pages/TicketDetailPage.jsx`, `frontend/src/components/TicketForm.jsx`, `frontend/src/components/TicketActivityTimeline.jsx`, `frontend/src/utils/ticketTransitions.js`, `frontend/src/styles.css` | 3/4 - implemented; Phase 4 independently verified |
| Ticket API bearer-token and role-transition regressions | `frontend/test/apiClient.test.js`, `frontend/test/ticketTransitions.test.js`, `frontend/test/ticketStatus.test.js` | 3/4 - implemented; Phase 4 independently verified |
| Persistent priority SLA policies and administrator policy UI | `backend/src/models/SlaPolicy.js`, `backend/src/services/slaPolicyService.js`, `backend/src/controllers/slaPolicyController.js`, `backend/src/routes/slaPolicyRoutes.js`, `frontend/src/pages/AdminSlaPoliciesPage.jsx` | 5 - implemented; independent policy/persistence browser checks reported |
| Ticket SLA snapshots, response/resolution deadlines, breach and escalation history | `backend/src/models/Ticket.js`, `backend/src/services/ticketSla.js`, `backend/src/services/ticketService.js` | 5 - implemented; selected lifecycle and deadline browser checks reported |
| In-process SLA scheduler, atomic breach recording, startup/shutdown configuration | `backend/src/services/slaMonitorService.js`, `backend/src/config/sla.js`, `backend/src/server.js` | 5 - implemented; scheduler breach and duplicate-escalation checks reported |
| SLA ticket indicators, detail/list display, and system activity entries | `frontend/src/utils/sla.js`, `frontend/src/components/TicketSlaSummary.jsx`, `frontend/src/components/TicketActivityTimeline.jsx`, `frontend/src/pages/TicketDetailPage.jsx`, `frontend/src/pages/TicketListPage.jsx` | 5 - implemented; selected browser workflows reported |
| SLA policy, monitor, concurrency, and legacy-ticket tests | `backend/test/slaConfig.test.js`, `backend/test/slaPolicies.test.js`, `backend/test/ticketSla.test.js`, `backend/test/slaMonitor.test.js`, `frontend/test/sla.test.js` | 5 - CodeZero tests and independent automated verification passed |
| Phase 5 independent developer test and browser verification record | `docs/TESTING.md`, `docs/DEVELOPMENT-LOG.md`, `docs/CODEZERO-ACTIVITY-LOG.md` | 5 - reported workflows documented; see testing notes for scope and limitations |
| Separate persistent ticket comments, server-owned authorship/time, visibility checks, pagination, and closed-ticket read-only behavior | `backend/src/models/TicketComment.js`, `backend/src/services/ticketCommentService.js`, `backend/src/controllers/ticketCommentController.js`, `backend/src/routes/ticketRoutes.js` | 6 - implemented |
| Persistent per-user notifications, recipient revalidation, event-key deduplication, and retryable source intents | `backend/src/models/Notification.js`, `backend/src/models/notificationIntentSchema.js`, `backend/src/services/notificationService.js`, `backend/src/services/notificationDispatcher.js`, `backend/src/config/notifications.js` | 6 - implemented |
| Notification APIs, polling badge/list, comment UI, and current-role visibility controls | `backend/src/controllers/notificationController.js`, `backend/src/routes/notificationRoutes.js`, `frontend/src/components/NotificationNavLink.jsx`, `frontend/src/components/TicketComments.jsx`, `frontend/src/pages/NotificationsPage.jsx`, `frontend/src/utils/notifications.js` | 6 - implemented |
| Comment privacy, notification recipient/access, retry, deduplication, lifecycle, and frontend helper tests | `backend/test/commentsNotifications.test.js`, `backend/test/notification*.test.js`, `frontend/test/notifications.test.js`, `frontend/test/apiClient.test.js` | 6 - CodeZero and independent automated verification passed |
| Phase 6 API, architecture decisions, development and verification history | `README.md`, `docs/API-REFERENCE.md`, `docs/DECISIONS.md`, `docs/DEVELOPMENT-LOG.md`, `docs/TESTING.md`, `docs/CODEZERO-ACTIVITY-LOG.md` | 6 - implemented, independently tested and documented |
| Role-specific database-backed dashboards, bounded activity feeds, SLA summaries, and administrator user counts | `backend/src/routes/dashboardRoutes.js`, `backend/src/controllers/dashboardController.js`, `backend/src/services/dashboardService.js`, `frontend/src/pages/DashboardPage.jsx`, `frontend/src/styles.css` | 7 - implemented; backend integration tests cover role scopes and SLA metrics |
| Authorized ticket search, combined filters, severity sorting, deterministic pagination, and safe filter options | `backend/src/services/ticketService.js`, `backend/src/utils/validation.js`, `backend/src/models/Ticket.js`, `frontend/src/pages/TicketListPage.jsx`, `frontend/src/utils/ticketQuery.js` | 7 - implemented; query validation and isolated MongoDB integration tests cover filters and access |
| Phase 7 dashboard, search, validation, and frontend regressions | `backend/test/dashboard.test.js`, `backend/test/dashboardMetrics.test.js`, `backend/test/ticketAccess.test.js`, `backend/test/ticketValidation.test.js`, `backend/test/tickets.test.js`, `frontend/test/ticketQuery.test.js`, `frontend/test/apiClient.test.js` | 7 - implemented, independently tested and documented |
| Append-only audit event allowlists, source intents, immutable audit model, retries, deduplication, and filtered administrator API | `backend/src/utils/auditEvents.js`, `backend/src/models/auditIntentSchema.js`, `backend/src/models/AuditLog.js`, `backend/src/services/auditService.js`, `backend/src/services/auditDispatcher.js`, `backend/src/controllers/auditController.js`, `backend/src/routes/auditRoutes.js`, `backend/src/utils/validation.js` | 8 - implemented |
| Administrator audit-log route, filters, UTC dates, safe details, loading/error/empty states, and pagination | `frontend/src/pages/AdminAuditLogPage.jsx`, `frontend/src/utils/auditLog.js`, `frontend/src/App.jsx`, `frontend/src/styles.css` | 8 - implemented; browser verification not claimed |
| Startup environment validation, readiness, bounded idempotent shutdown, safe structured logging, and worker recovery | `backend/src/config/environment.js`, `backend/src/server.js`, `backend/src/app.js`, `backend/src/config/database.js`, `backend/src/utils/operationalLogger.js`, `backend/src/services/auditDispatcher.js`, existing SLA and notification workers | 8 - implemented |
| Audit persistence/API/auth/privacy/retry/concurrency/SLA tests, readiness and lifecycle tests, unknown-role fail-closed regression, audit query helper tests | `backend/test/auditEvents.test.js`, `backend/test/auditDispatcher.test.js`, `backend/test/audit.integration.test.js`, `backend/test/server.test.js`, `backend/test/slaMonitor.test.js`, `backend/test/app.test.js`, `backend/test/ticketAccess.test.js`, `frontend/test/auditLog.test.js` | 8 - implemented; test results in `docs/TESTING.md` |
| External notification delivery and ticket deletion | Not created | Not implemented |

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
