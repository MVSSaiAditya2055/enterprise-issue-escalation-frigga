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
| Ticket-driven dashboards, ticket search, and analytics | Not created | Planned |
| Comments, notifications, advanced search, analytics, full system audit logging, and ticket deletion | Not created | Planned |
