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
| Authenticated ticket API, role/ownership policies, validation, and status transitions | `backend/src/routes/ticketRoutes.js`, `backend/src/controllers/ticketController.js`, `backend/src/services/ticketService.js`, `backend/src/utils/validation.js` | 3 - implemented |
| Ticket backend validation and isolated MongoDB integration coverage | `backend/test/ticketValidation.test.js`, `backend/test/tickets.test.js` | 3 - implemented |
| Authenticated responsive ticket list, create, detail, edit, and status UI | `frontend/src/App.jsx`, `frontend/src/pages/TicketListPage.jsx`, `frontend/src/pages/TicketCreatePage.jsx`, `frontend/src/pages/TicketDetailPage.jsx`, `frontend/src/components/TicketForm.jsx`, `frontend/src/styles.css` | 3 - implemented |
| Ticket API bearer-token regression | `frontend/test/apiClient.test.js` | 3 - implemented |
| Department assignment, workload, and escalation | Not created | Planned |
| SLA scheduling and notifications | Not created | Planned |
| Ticket-driven dashboards, ticket search, and analytics | Not created | Planned |
| Ticket activity history, comments, audit trail, and deletion | Not created | Planned |
