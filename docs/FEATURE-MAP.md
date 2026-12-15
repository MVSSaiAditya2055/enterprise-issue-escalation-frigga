# Feature-to-File Map

| Feature | Files | Phase |
| --- | --- | --- |
| API bootstrap and MongoDB connection | `backend/src/server.js`, `backend/src/app.js`, `backend/src/config/database.js` | 1 - implemented |
| Consistent API errors and unknown-route JSON response | `backend/src/app.js`, `backend/src/middleware/errorHandler.js` | 1 - implemented |
| Public employee registration and login | `backend/src/controllers/authController.js`, `backend/src/routes/authRoutes.js`, `backend/src/models/User.js`, `backend/src/utils/validation.js` | 1 - implemented |
| JWT and active-account authorization | `backend/src/middleware/auth.js`, `backend/src/middleware/errorHandler.js` | 1 - implemented |
| React registration, login, protected landing page, and race-safe auth restoration | `frontend/src/App.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/components/AuthForm.jsx`, `frontend/src/pages/` | 1 - implemented |
| Frontend API requests and safe transport/response errors | `frontend/src/api/client.js`, `frontend/test/apiClient.test.js` | 1 - implemented |
| API contract and architecture decisions | `docs/API-REFERENCE.md`, `docs/DECISIONS.md` | 1 - implemented |
| Development and test records | `docs/DEVELOPMENT-LOG.md`, `docs/TESTING.md` | 1 - implemented |
| CodeZero activity provenance | `docs/CODEZERO-ACTIVITY-LOG.md` | 1 - recorded |
| Ticket creation, lifecycle, history, and comments | Not created | Planned |
| Department assignment, workload, and escalation | Not created | Planned |
| SLA scheduling and notifications | Not created | Planned |
| Role-specific dashboards, search, and analytics | Not created | Planned |
| Administration and audit trail | Not created | Planned |
